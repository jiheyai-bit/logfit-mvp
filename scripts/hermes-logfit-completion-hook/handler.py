import json
import os
import subprocess
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

PROJECT_ROOT = Path('/home/jhkim/logfit-mvp')
PARSER = PROJECT_ROOT / 'scripts' / 'logfit-completion.js'
EVENT_WRITER = PROJECT_ROOT / 'scripts' / 'logfit-telegram-event.js'
SCHEDULE_ID = 'routine-hangang-5km-fasted'
WEATHER_SCHEDULE_ID = 'routine-hangang-5km-weather'


def handle(event_type: str, context: dict):
    if event_type != 'agent:start' or context.get('platform') != 'telegram':
        return
    message = context.get('message', '')
    if not isinstance(message, str) or not message.strip():
        return
    try:
        subprocess.run(
            ['node', str(EVENT_WRITER), json.dumps({'text': message, 'schedule_id': WEATHER_SCHEDULE_ID}, ensure_ascii=False)],
            cwd=str(PROJECT_ROOT), capture_output=True, text=True, timeout=5, check=False,
        )
    except Exception as error:
        print(f'[logfit-completion] event writer error: {error}')
    payload = {
        'text': message,
        'record_date': datetime.now(ZoneInfo('Asia/Seoul')).date().isoformat(),
        'schedule_id': SCHEDULE_ID,
    }
    try:
        result = subprocess.run(
            ['node', str(PARSER), json.dumps(payload, ensure_ascii=False)],
            cwd=str(PROJECT_ROOT),
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        if result.returncode != 0:
            print(f'[logfit-completion] parser failed: {result.stderr[-300:]}')
            return
        parsed = json.loads(result.stdout or '{}')
        if parsed.get('matched'):
            print(f"[logfit-completion] saved={parsed.get('created')} record_id={parsed.get('record_id')}")
    except Exception as error:
        print(f'[logfit-completion] hook error: {error}')
