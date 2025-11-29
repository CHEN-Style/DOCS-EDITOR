import express from "express";
import cors from "cors";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { v4 as uuidv4 } from "uuid";
import dotenv from "dotenv";
import { spawn } from "child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 从 backend 目录加载 .env 文件（而不是当前工作目录）
dotenv.config({ path: path.join(__dirname, "..", ".env") });

const app = express();
const PORT = process.env.PORT || 3001;
// ONLYOFFICE 容器访问后端用的主机地址（例如 host.docker.internal:3001）
const ONLYOFFICE_BACKEND_HOST = process.env.ONLYOFFICE_BACKEND_HOST;

// 以 task 目录为唯一真源：
// 每个任务对应一个目录：backend/data/task/<taskId>/，其中包含一个或多个 .docx 文件。
const taskRootDir = path.join(__dirname, "..", "data", "task");
if (!fs.existsSync(taskRootDir)) {
  fs.mkdirSync(taskRootDir, { recursive: true });
}

/**
 * 生成 taskId：形如 20251128-120101-abcde
 * - 前缀：日期 + 时间（到秒）
 * - 后缀：5 位随机小写字母
 */
function generateTaskId() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const datePart = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
  ].join("");
  const timePart = [pad(now.getHours()), pad(now.getMinutes()), pad(now.getSeconds())].join(
    ""
  );

  const letters = "abcdefghijklmnopqrstuvwxyz";
  let rand = "";
  for (let i = 0; i < 5; i++) {
    rand += letters[Math.floor(Math.random() * letters.length)];
  }

  return `${datePart}${timePart}-${rand}`;
}

function getTaskDir(taskId) {
  return path.join(taskRootDir, taskId);
}

function ensureTaskDir(taskId) {
  const dir = getTaskDir(taskId);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function findDocxInTaskDir(taskId) {
  const dir = getTaskDir(taskId);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    return null;
  }
  const files = fs.readdirSync(dir);
  const match = files.find((f) => f.toLowerCase().endsWith(".docx") || f.toLowerCase().endsWith(".doc"));
  return match ? path.join(dir, match) : null;
}

// Multer 用于处理上传
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      // 为每次上传生成一个新的 taskId，并在 backend/data/task/<taskId>/ 下创建目录
      if (!req.taskId) {
        req.taskId = generateTaskId();
      }
      const dir = ensureTaskDir(req.taskId);
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      // 文件名本身对 Agent SDK 不敏感，只要在该 task 目录下存在一个 .docx 即可。
      // 这里保留原始扩展名，文件名统一为 document.<ext>
      const ext = path.extname(file.originalname) || ".docx";
      cb(null, `document${ext}`);
    },
  }),
});

app.use(cors());
app.use(express.json());

// 仅供测试，列出已有任务及对应 DOCX
app.get("/api/docs", (req, res) => {
  if (!fs.existsSync(taskRootDir)) {
    return res.json({ files: [] });
  }

  const taskIds = fs
    .readdirSync(taskRootDir)
    .filter((name) => {
      const full = path.join(taskRootDir, name);
      return fs.statSync(full).isDirectory();
    });

  const files = taskIds
    .map((taskId) => {
      const docPath = findDocxInTaskDir(taskId);
      if (!docPath) return null;
      return {
        id: taskId,
        fileName: path.basename(docPath),
      };
    })
    .filter(Boolean);

  res.json({ files });
});

// 上传 docx
app.post("/api/upload", upload.single("file"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  const taskId = req.taskId || uuidv4();

  res.json({
    // 前端和 ONLYOFFICE 使用的文档 ID 即为 taskId，
    // 与 Python Agent SDK 的 task_id 一致，确保以 task 目录为唯一真源。
    id: taskId,
    fileName: req.file.originalname,
  });
});

/**
 * 面向前端的问答接口：
 *   POST /api/tasks/:taskId/qa
 *
 * 请求体：
 *   {
 *     "snippet": "...",
 *     "question": "...",
 *     "sessionId": "optional",
 *     "userId": "optional"
 *   }
 *
 * 返回体：
 *   { "answer": "..." }
 */
app.post("/api/tasks/:taskId/qa", async (req, res) => {
  const { taskId } = req.params;
  const { snippet = "", question = "", sessionId, userId } = req.body || {};

  if (!taskId) {
    return res.status(400).json({ error: "Missing taskId" });
  }
  if (!snippet && !question) {
    return res.status(400).json({ error: "snippet 或 question 至少需要一个" });
  }

  // 确认该 taskId 下存在 DOCX 文件，避免无意义调用
  const docPath = findDocxInTaskDir(taskId);
  if (!docPath) {
    return res.status(404).json({ error: `Task ${taskId} not found or no DOCX in task dir` });
  }

  const pythonPath = process.env.PYTHON_PATH || "python";
  const scriptPath = path.join(__dirname, "..", "agent-sdk", "doc_agent.py");

  // 调试日志：确认使用的 Python 路径
  console.log("[Agent] Using Python:", pythonPath);
  console.log("[Agent] Script path:", scriptPath);

  const payload = {
    task_id: taskId,
    session_id: sessionId || taskId,
    user_id: userId || "anonymous",
    snippet,
    question,
  };

  const child = spawn(pythonPath, [scriptPath], {
    stdio: ["pipe", "pipe", "pipe"],
    // 设置工作目录为 backend，确保相对路径正确
    cwd: path.join(__dirname, ".."),
    // Windows 上强制使用 UTF-8 编码，避免中文乱码
    env: {
      ...process.env,
      PYTHONIOENCODING: "utf-8",
      PYTHONUTF8: "1",
    },
  });

  let stdout = "";
  let stderr = "";

  child.stdout.on("data", (data) => {
    stdout += data.toString("utf8");
  });

  child.stderr.on("data", (data) => {
    stderr += data.toString("utf8");
  });

  child.on("error", (err) => {
    console.error("Failed to start Python process:", err);
    res.status(500).json({ error: "Failed to start Python process" });
  });

  child.on("close", (code) => {
    console.log("[Agent] Python exited with code:", code);
    console.log("[Agent] stdout:", stdout);
    console.log("[Agent] stderr:", stderr);
    
    if (code !== 0) {
      console.error("Python exited with code", code, "stderr:", stderr);
      // 如果 stderr 为空但 stdout 有内容，可能是错误信息在 stdout 中
      const errorDetail = stderr.trim() || stdout.trim();
      return res.status(500).json({
        error: "Python agent execution failed",
        detail: errorDetail,
      });
    }

    let parsed;
    try {
      parsed = stdout ? JSON.parse(stdout) : {};
    } catch (e) {
      console.error("Failed to parse Python stdout as JSON:", e, stdout);
      return res
        .status(500)
        .json({ error: "Invalid JSON from Python agent", raw: stdout });
    }

    if (parsed.error) {
      return res.status(500).json({ error: parsed.error });
    }

    return res.json({ answer: parsed.answer || "" });
  });

  // 把 JSON payload 写入 Python 进程的 stdin
  child.stdin.write(JSON.stringify(payload), "utf8");
  child.stdin.end();
});

// 提供文件下载给 ONLYOFFICE
app.get("/api/files/:id", (req, res) => {
  const { id } = req.params;
  const filePath = findDocxInTaskDir(id);
  if (!filePath) {
    return res.status(404).send("File not found");
  }
  res.download(filePath);
});

// ONLYOFFICE 编辑配置
app.get("/api/editor-config/:id", (req, res) => {
  const { id } = req.params;
  const filePath = findDocxInTaskDir(id);
  if (!filePath) {
    return res.status(404).json({ error: "File not found" });
  }

  const docsServer = process.env.ONLYOFFICE_DOCS_URL || "http://localhost:8080";
  const fileName = path.basename(filePath);
  const fileExt = path.extname(fileName).replace(".", "") || "docx";

  // ONLYOFFICE 文档服务器是在 Docker 容器里运行的，
  // 它无法访问宿主机的 localhost，所以这里使用一个可配置的主机地址。
  const backendHostForDocs = ONLYOFFICE_BACKEND_HOST || req.get("host");
  const docUrl = `http://${backendHostForDocs}/api/files/${id}`;
  const callbackUrl = `http://${backendHostForDocs}/api/callback/${id}`;

  // 最简配置（假设 ONLYOFFICE 已关闭 JWT）
  const config = {
    documentType: "word",
    document: {
      title: fileName,
      url: docUrl,
      fileType: fileExt,
      key: id,
    },
    editorConfig: {
      callbackUrl,
      lang: "zh-CN",
      customization: {
        autosave: true,
      },
    },
  };

  res.json({
    config,
    docsServer,
  });
});

// ONLYOFFICE 保存回调
app.post("/api/callback/:id", express.json(), (req, res) => {
  /*
    参考官方回调格式：
    status === 2 时表示文档已保存到 ONLYOFFICE，需要我们去下载并覆盖本地文件。
  */
  const { id } = req.params;
  const body = req.body || {};
  const { status, url: fileUrl } = body;

  if (status === 2 && fileUrl) {
    const filePath = findDocxInTaskDir(id);
    if (!filePath) {
      return res.json({ error: 1 });
    }

    // 从 ONLYOFFICE 下载最新文件覆盖本地
    fetch(fileUrl)
      .then((r) => {
        if (!r.ok) throw new Error("Failed to download updated file");
        return r.arrayBuffer();
      })
      .then((buf) => {
        fs.writeFileSync(filePath, Buffer.from(buf));
        res.json({ error: 0 });
      })
      .catch((e) => {
        console.error(e);
        res.json({ error: 1 });
      });
  } else {
    // 其他状态直接返回成功即可
    res.json({ error: 0 });
  }
});

app.listen(PORT, () => {
  console.log(`Backend server is running at http://localhost:${PORT}`);
});


