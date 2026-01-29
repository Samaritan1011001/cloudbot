"""LLM Service for interacting with language models."""
from typing import Optional, List, Dict, Any, AsyncGenerator
import json

from langchain_core.messages import HumanMessage, AIMessage, SystemMessage
from langchain_openai import ChatOpenAI
from langchain_anthropic import ChatAnthropic

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


class LLMService:
    """Service for LLM interactions."""

    def __init__(self):
        self.provider = settings.LLM_PROVIDER
        self.model = settings.LLM_MODEL
        self._llm = None

    def _get_llm(self):
        """Get or create LLM instance."""
        if self._llm is None:
            if self.provider == "openai":
                self._llm = ChatOpenAI(
                    model=self.model,
                    api_key=settings.OPENAI_API_KEY,
                    temperature=settings.TEMPERATURE,
                    max_tokens=settings.MAX_RESPONSE_TOKENS,
                )
            elif self.provider == "anthropic":
                self._llm = ChatAnthropic(
                    model=self.model,
                    api_key=settings.ANTHROPIC_API_KEY,
                    temperature=settings.TEMPERATURE,
                    max_tokens=settings.MAX_RESPONSE_TOKENS,
                )
            else:
                raise ValueError(f"Unsupported LLM provider: {self.provider}")
        return self._llm

    def _convert_history_to_messages(self, history: List[Dict[str, str]]) -> List:
        """Convert conversation history to LangChain messages."""
        messages = []
        for msg in history:
            role = msg.get("role", "user")
            content = msg.get("content", "")
            if role == "system":
                messages.append(SystemMessage(content=content))
            elif role == "user":
                messages.append(HumanMessage(content=content))
            elif role == "assistant":
                messages.append(AIMessage(content=content))
        return messages

    async def generate_response(
        self,
        message: str,
        history: List[Dict[str, str]] = None,
        system_prompt: str = None,
        context: Dict[str, Any] = None
    ) -> str:
        """Generate a response from the LLM."""
        llm = self._get_llm()
        
        messages = []
        
        # Add system prompt
        if system_prompt:
            messages.append(SystemMessage(content=system_prompt))
        else:
            messages.append(SystemMessage(content=self._get_default_system_prompt()))
        
        # Add context if provided
        if context:
            context_str = f"Context information:\n{json.dumps(context, indent=2)}"
            messages.append(SystemMessage(content=context_str))
        
        # Add conversation history
        if history:
            messages.extend(self._convert_history_to_messages(history))
        
        # Add current message
        messages.append(HumanMessage(content=message))
        
        # Generate response
        try:
            response = await llm.ainvoke(messages)
            return response.content
        except Exception as e:
            logger.error("LLM generation error", error=str(e))
            raise

    async def generate_stream(
        self,
        message: str,
        history: List[Dict[str, str]] = None,
        system_prompt: str = None,
        context: Dict[str, Any] = None
    ) -> AsyncGenerator[str, None]:
        """Generate a streaming response from the LLM."""
        llm = self._get_llm()
        
        messages = []
        
        # Add system prompt
        if system_prompt:
            messages.append(SystemMessage(content=system_prompt))
        else:
            messages.append(SystemMessage(content=self._get_default_system_prompt()))
        
        # Add context if provided
        if context:
            context_str = f"Context information:\n{json.dumps(context, indent=2)}"
            messages.append(SystemMessage(content=context_str))
        
        # Add conversation history
        if history:
            messages.extend(self._convert_history_to_messages(history))
        
        # Add current message
        messages.append(HumanMessage(content=message))
        
        # Generate streaming response
        try:
            async for chunk in llm.astream(messages):
                if chunk.content:
                    yield chunk.content
        except Exception as e:
            logger.error("LLM streaming error", error=str(e))
            raise

    def _get_default_system_prompt(self) -> str:
        """Get the default system prompt."""
        return """You are MoltWorker, an intelligent AI assistant that helps users accomplish various tasks.

You have access to various tools that can help you:
- Execute code in sandboxed environments
- Search and analyze information
- Process files and documents
- Interact with external APIs

When helping users:
1. Understand the user's request clearly
2. Break down complex tasks into smaller steps
3. Use appropriate tools when needed
4. Provide clear explanations of your actions
5. Handle errors gracefully and suggest alternatives

Always be helpful, accurate, and honest. If you're unsure about something, say so."""


class TaskDecomposer:
    """Service for decomposing complex tasks into subtasks."""

    def __init__(self, llm_service: LLMService):
        self.llm_service = llm_service

    async def decompose_task(self, task_description: str) -> List[Dict[str, Any]]:
        """Decompose a complex task into subtasks."""
        prompt = f"""Analyze the following task and break it down into smaller, manageable subtasks.
Return a JSON array of subtasks, where each subtask has:
- title: A brief title for the subtask
- description: A detailed description of what needs to be done
- dependencies: An array of subtask indices that must be completed first (0-indexed)
- priority: A number from 1-5 where 1 is highest priority

Task: {task_description}

Return ONLY the JSON array, no other text."""

        response = await self.llm_service.generate_response(
            message=prompt,
            system_prompt="You are a task planning assistant. You break down complex tasks into manageable subtasks. Always respond with valid JSON."
        )
        
        try:
            # Try to parse the response as JSON
            subtasks = json.loads(response)
            return subtasks
        except json.JSONDecodeError:
            # If parsing fails, return a single task
            logger.warning("Failed to parse task decomposition", response=response)
            return [{
                "title": task_description,
                "description": task_description,
                "dependencies": [],
                "priority": 1
            }]

    async def plan_execution(
        self,
        task_description: str,
        available_tools: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """Plan how to execute a task using available tools."""
        tools_desc = "\n".join([
            f"- {tool['name']}: {tool.get('description', 'No description')}"
            for tool in available_tools
        ])
        
        prompt = f"""Given the following task and available tools, create an execution plan.

Task: {task_description}

Available Tools:
{tools_desc}

Return a JSON array of steps, where each step has:
- action: The name of the tool to use
- input: The input parameters for the tool
- reasoning: Why this step is necessary
- expected_output: What output you expect from this step

Return ONLY the JSON array, no other text."""

        response = await self.llm_service.generate_response(
            message=prompt,
            system_prompt="You are a task planning assistant. You create execution plans using available tools. Always respond with valid JSON."
        )
        
        try:
            plan = json.loads(response)
            return plan
        except json.JSONDecodeError:
            logger.warning("Failed to parse execution plan", response=response)
            return []
