"""End-to-end check of a Blender MCP server: start it over stdio exactly as Claude Code does, list its tools, call some.

Usage: uv run --with "mcp>=1.26,<2" python mcp_smoke.py <server> list
       uv run --with "mcp>=1.26,<2" python mcp_smoke.py <server> call <tool> '<json args>' [<tool> '<json>' ...]
<server> is a key of mcpServers in ~/.claude.json (mifblender, blender-mcp).
"""
import asyncio
import json
import os
import sys

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def main():
    name, mode, rest = sys.argv[1], sys.argv[2], sys.argv[3:]
    cfg = json.load(open(os.path.expanduser("~/.claude.json"), encoding="utf-8"))["mcpServers"][name]
    env = dict(os.environ, **cfg.get("env", {}))
    params = StdioServerParameters(command=cfg["command"], args=cfg["args"], env=env)
    async with stdio_client(params) as (r, w):
        async with ClientSession(r, w) as s:
            init = await s.initialize()
            print("server:", init.serverInfo.name, init.serverInfo.version)
            tools = (await s.list_tools()).tools
            print("tools:", len(tools))
            if mode == "list":
                for t in tools:
                    print(" -", t.name, "|", (t.description or "").splitlines()[0][:110])
                return
            for i in range(0, len(rest), 2):
                tool, args = rest[i], json.loads(rest[i + 1])
                res = await s.call_tool(tool, args)
                text = " ".join(getattr(c, "text", "") for c in res.content)
                print(f"== {tool} error={res.isError}\n{text[:1500]}")


asyncio.run(main())
