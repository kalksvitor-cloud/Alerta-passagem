"""cairo_bridge — ponte entre o executor MT5 do CAIRO AI TRADER e o Web Dashboard.

Projeto para NUNCA atrapalhar a execução:
* `publish()` apenas grava num outbox SQLite local (microssegundos) e retorna.
* Uma thread de fundo envia lotes à API com backoff; se a API cair, os eventos esperam no disco.
* Outra thread puxa comandos (pausar/retomar novas entradas) e entrega ao motor via callback.
  O motor decide aplicar ou recusar; a ponte só relata.
* Sem dependências externas (Python >= 3.9).

Uso mínimo no executor:

    from cairo_bridge import CairoBridge
    bridge = CairoBridge(api_url="https://painel.exemplo.com", token=os.environ["CAIRO_INGEST_TOKEN"],
                         instance_id="vps-01", outbox_path="cairo_outbox.db",
                         on_command=engine.handle_dashboard_command)
    bridge.start()
    ...
    bridge.decision(...)                 # avaliação do motor (aceita/rejeitada)
    bridge.deal_from_mt5(deal)           # SOMENTE após confirmação do MT5
    bridge.position_from_mt5(pos, opened=True, decision_uid=uid)
"""
from .bridge import CairoBridge, Command  # noqa: F401
from . import mt5_adapter  # noqa: F401

__all__ = ["CairoBridge", "Command", "mt5_adapter"]
__version__ = "1.0.0"
