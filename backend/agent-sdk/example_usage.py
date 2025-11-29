#!/usr/bin/env python3
"""
示例：演示 DOC Agent 的两种工作模式

使用前请确保：
1. 已安装依赖：pip install -r requirements.txt
2. 已配置 API key（在 local_config.py 中）
3. 存在测试文档：backend/data/task/<task_id>/*.docx
"""

import asyncio
from doc_agent import answer_question_with_snippet


async def example_snippet_based_qa():
    """示例 1：基于片段的问答"""
    print("=" * 60)
    print("示例 1：基于片段的问答")
    print("=" * 60)
    
    # 假设用户从文档中选中了这段文字
    snippet = """
    机器学习是人工智能的一个分支，它使计算机能够在没有明确编程的情况下学习。
    通过分析大量数据，机器学习算法可以识别模式并做出预测。
    """
    
    # 用户提问
    question = "这段关于机器学习的描述在文档其他地方也出现过吗？"
    
    answer = await answer_question_with_snippet(
        task_id="example-task",
        session_id="demo-session-1",
        user_id="demo-user",
        snippet=snippet,
        question=question,
    )
    
    print(f"\n片段：\n{snippet}")
    print(f"\n问题：{question}")
    print(f"\n回答：\n{answer}")
    print("\n")


async def example_direct_document_qa():
    """示例 2：直接文档问答（无片段）"""
    print("=" * 60)
    print("示例 2：直接文档问答（无片段）")
    print("=" * 60)
    
    # 用户直接询问文档内容，不提供片段
    question = "请总结一下这个文档的主要内容和关键要点"
    
    answer = await answer_question_with_snippet(
        task_id="example-task",
        session_id="demo-session-1",
        user_id="demo-user",
        snippet="",  # 空字符串表示没有片段
        question=question,
    )
    
    print(f"\n问题：{question}")
    print(f"\n回答：\n{answer}")
    print("\n")


async def example_multi_turn_conversation():
    """示例 3：多轮对话（利用 Memory）"""
    print("=" * 60)
    print("示例 3：多轮对话（利用 Memory）")
    print("=" * 60)
    
    session_id = "demo-session-2"
    user_id = "demo-user"
    task_id = "example-task"
    
    # 第一轮：基于片段提问
    snippet1 = "深度学习是机器学习的一个子领域。"
    question1 = "这段话说的是什么？"
    
    answer1 = await answer_question_with_snippet(
        task_id=task_id,
        session_id=session_id,
        user_id=user_id,
        snippet=snippet1,
        question=question1,
    )
    
    print(f"\n[第 1 轮]")
    print(f"片段：{snippet1}")
    print(f"问题：{question1}")
    print(f"回答：{answer1}\n")
    
    # 第二轮：不提供片段，引用之前的对话
    question2 = "刚才提到的深度学习，在文档中还有更详细的介绍吗？"
    
    answer2 = await answer_question_with_snippet(
        task_id=task_id,
        session_id=session_id,
        user_id=user_id,
        snippet="",  # 不提供新片段
        question=question2,
    )
    
    print(f"[第 2 轮]")
    print(f"问题：{question2}")
    print(f"回答：{answer2}\n")


async def main():
    """运行所有示例"""
    print("\n" + "🤖 DOC Agent 使用示例".center(60) + "\n")
    
    try:
        # 运行示例 1：基于片段的问答
        await example_snippet_based_qa()
        
        # 运行示例 2：直接文档问答
        await example_direct_document_qa()
        
        # 运行示例 3：多轮对话
        await example_multi_turn_conversation()
        
        print("=" * 60)
        print("✅ 所有示例执行完成！")
        print("=" * 60)
        
    except FileNotFoundError:
        print("\n❌ 错误：找不到测试文档")
        print("请确保 backend/data/task/example-task/ 目录下存在 .docx 文件")
    except Exception as e:
        print(f"\n❌ 执行出错：{e}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    asyncio.run(main())

