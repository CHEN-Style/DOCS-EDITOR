"""
Agent SDK for DOCX-aware question answering agents based on Google ADK.

Core entrypoint:
    - answer_question_with_snippet(...)

This module is intended to be imported by the Node backend or other
Python callers, not run directly.
"""

from .doc_agent import answer_question_with_snippet  # noqa: F401


