import asyncio
from typing import Dict, Set
from uuid import UUID

from fastapi import WebSocket


class LiveEntryHub:
    """In-memory WebSocket connection hub for live entry updates per event."""

    def __init__(self) -> None:
        self._connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, event_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.setdefault(event_id, set()).add(websocket)

    def disconnect(self, event_id: str, websocket: WebSocket) -> None:
        conns = self._connections.get(event_id)
        if conns and websocket in conns:
            conns.remove(websocket)
            if not conns:
                self._connections.pop(event_id, None)

    async def broadcast(self, event_id: UUID | str, payload: dict) -> None:
        key = str(event_id)
        conns = list(self._connections.get(key, set()))
        dead: list[WebSocket] = []
        for ws in conns:
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(key, ws)

    def broadcast_sync(self, event_id: UUID | str, payload: dict) -> None:
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(self.broadcast(event_id, payload))
        except RuntimeError:
            pass


live_entry_hub = LiveEntryHub()
