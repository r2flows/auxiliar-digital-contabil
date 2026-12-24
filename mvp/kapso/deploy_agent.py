"""Crea (o actualiza) el agente de prueba "Auxiliar Digital" en Kapso.

Uso:
    python3 -I mvp/kapso/deploy_agent.py            # muestra el plan (no crea nada)
    python3 -I mvp/kapso/deploy_agent.py --apply    # crea workflow, trigger y lo activa

Lee del archivo .env de la raíz del repo (nunca se sube a git):
    KAPSO_API_KEY_CONTABIL          clave del proyecto NUEVO de Kapso para este negocio
    KAPSO_PHONE_NUMBER_ID_CONTABIL  phone_number_id del número de prueba (opcional; si falta
                                    se listan los números del proyecto y no se crea trigger)
    KAPSO_MODEL_CONTABIL            modelo del nodo agente (opcional, por defecto claude-sonnet-5-5)
    ESCRITORIO_DEMO                 nombre del escritório ficticio (opcional)
"""
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
API = "https://api.kapso.ai/platform/v1"
SLUG = "auxiliar-digital-teste"


def load_env():
    env = {}
    for line in (ROOT / ".env").read_text().splitlines():
        m = re.match(r"\s*([A-Za-z_]\w*)\s*=\s*(.*)\s*$", line)
        if m:
            env.setdefault(m.group(1), m.group(2).strip().strip('"').strip("'"))
    return env


def call(method, path, key, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        API + path, data=data, method=method,
        headers={"X-API-Key": key, "Content-Type": "application/json", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        sys.exit(f"Error {e.code} en {method} {path}: {e.read().decode()[:500]}")


def definition(env):
    prompt = (HERE / "system_prompt.md").read_text().replace("{ESCRITORIO}", env.get("ESCRITORIO_DEMO", "Contábil Exemplo"))
    return {
        "nodes": [
            {"id": "start", "type": "flow-node", "position": {"x": 100, "y": 100},
             "data": {"node_type": "start", "config": {}, "display_name": "Início"}},
            {"id": "auxiliar", "type": "flow-node", "position": {"x": 380, "y": 100},
             "data": {"node_type": "agent", "display_name": "Auxiliar Digital",
                      "config": {
                          "system_prompt": prompt,
                          "provider_model_name": env.get("KAPSO_MODEL_CONTABIL", "claude-sonnet-5-5"),
                          "temperature": 0.2,
                          "max_tokens": 600,
                          "max_iterations": 6,
                          "message_delivery_mode": "auto_send_assistant_text",
                          "enabled_default_tools": ["complete_task"],
                          "flow_agent_knowledge_bases": [{
                              "name": "FAQ",
                              "description": "Vencimentos, prazos e como enviar documentos ao escritório (teste)",
                              "knowledge_base_text": (HERE / "faq.txt").read_text(),
                          }],
                      }}},
        ],
        "edges": [{"source": "start", "target": "auxiliar", "label": "next"}],
    }


def main():
    apply = "--apply" in sys.argv
    env = load_env()
    # --key-var NOMBRE permite usar otra variable del .env (p. ej. KAPSO_API_KEY para el Sandbox)
    key_var = sys.argv[sys.argv.index("--key-var") + 1] if "--key-var" in sys.argv else "KAPSO_API_KEY_CONTABIL"
    if "--phone" in sys.argv:
        env["KAPSO_PHONE_NUMBER_ID_CONTABIL"] = sys.argv[sys.argv.index("--phone") + 1]
    key = env.get(key_var)
    if not key:
        sys.exit(f"Falta {key_var} en .env (clave del proyecto de Kapso).")

    phones = call("GET", "/whatsapp/phone_numbers?per_page=50", key).get("data", [])
    print("Números del proyecto:")
    for p in phones:
        print(f"  - {p.get('name')} {p.get('display_phone_number')} status={p.get('status')} phone_number_id={p.get('phone_number_id')}")
    phone_id = env.get("KAPSO_PHONE_NUMBER_ID_CONTABIL")

    existing = [w for w in call("GET", "/workflows?per_page=100", key).get("data", []) if w.get("slug") == SLUG]
    print(f"Workflow '{SLUG}': {'existe' if existing else 'no existe'}; trigger para número: {phone_id or 'ninguno (falta KAPSO_PHONE_NUMBER_ID_CONTABIL)'}")
    if not apply:
        print("Modo simulación: agrega --apply para crear/actualizar.")
        return

    if existing:
        wf = existing[0]
        wf = call("PATCH", f"/workflows/{wf['id']}", key,
                  {"workflow": {"definition": definition(env), "lock_version": wf["lock_version"]}})["data"]
        print("Workflow actualizado:", wf["id"])
    else:
        wf = call("POST", "/workflows", key, {"workflow": {
            "name": "Auxiliar Digital (teste)", "slug": SLUG,
            "description": "Agente de prueba para escritórios contábeis: documentos, dudas de rutina y derivación al contador.",
            "definition": definition(env)}})["data"]
        print("Workflow creado:", wf["id"])

    if phone_id:
        triggers = call("GET", f"/workflows/{wf['id']}/triggers", key).get("data", [])
        if not any((t.get("triggerable") or {}).get("phone_number_id") == phone_id for t in triggers):
            t = call("POST", f"/workflows/{wf['id']}/triggers", key,
                     {"trigger": {"trigger_type": "inbound_message", "phone_number_id": phone_id, "active": True}})["data"]
            print("Trigger creado:", t.get("display_name"))
        wf = call("PATCH", f"/workflows/{wf['id']}", key,
                  {"workflow": {"status": "active", "lock_version": wf["lock_version"]}})["data"]
        print("Workflow activo:", wf.get("status"))
    else:
        print("Sin número configurado: el workflow queda en borrador.")


if __name__ == "__main__":
    main()
