# -*- coding: utf-8 -*-
"""Озвучка серии: edge-tts построчно, с повторами и возобновлением."""
import json
import os
import random
import subprocess
import sys
import time

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "build", "video", "vo")
os.makedirs(OUT, exist_ok=True)

VOICE = "ru-RU-DmitryNeural"
RATE = "-6%"
PITCH = "-2Hz"

LINES = [
    ("hook", "Правило первое: если свет в зале уже горит — не входи.", 0.45),
    ("intro", "Меня зовут неважно. Я работал здесь одну смену. Это памятка для следующего.", 0.55),
    ("r1", "Правило один. Свет включай сам. Если он включился до тебя — смена началась без тебя. А смены без сотрудника здесь не бывает.", 0.45),
    ("r2", "Правило два. Открой смену в терминале. Если терминал пишет: смена уже открыта — не переоткрывай. Просто работай быстрее.", 0.45),
    ("r3", "Правило три. Каждую коробку — в свою ячейку. Не влезает — не вскрывай. Поставь у стены, к остальным. Они тоже когда-то не влезли.", 0.45),
    ("r4", "Правило четыре. Никогда не называй код получения вслух. Клиент забыл телефон — введи код сам. Цифры не произноси. Их слышно.", 0.45),
    ("r5", "Правило пять. Если человек кричит и сносит коробки — это Витя. Витя не покупатель. Витя — погода. Чай, скидка, переждать.", 0.45),
    ("r6", "Правило шесть. Посылка тикает — не трогай. Мяукает — покорми. Стучит изнутри — постучи в ответ. Ответили — уходи в подсобку до утра.", 0.5),
    ("r7", "Правило семь. Долг забирают не по времени, а когда в кассе достаточно денег. Пришли раньше — значит, ты плохо считал.", 0.55),
    ("last", "И последнее. Если ты дослушал — ты уже принял смену. Ключ повернулся с той стороны. Начни с первого правила.", 0.8),
    ("cat", "И покорми кота. Он видел больше, чем ты.", 1.15),
    ("card", "Пэ-вэ-зэ. Смена. Десять смен. Один долг. И кот, который ждёт.", 0.3),
]


def duration(path):
    p = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", path],
        capture_output=True, text=True,
    )
    try:
        return float(p.stdout.strip())
    except Exception:
        return 0.0


def gen(text, media, subs, rate, pitch):
    cmd = [
        sys.executable, "-m", "edge_tts",
        "--voice=" + VOICE,
        "--rate=" + rate, "--pitch=" + pitch,
        "--text", text,
        "--write-media", media,
        "--write-subtitles", subs,
    ]
    for attempt in range(1, 41):
        for f in (media, subs):
            if os.path.exists(f):
                os.remove(f)
        subprocess.run(cmd, capture_output=True)
        if os.path.exists(media) and os.path.getsize(media) > 2000:
            return True
        wait = min(8.0, 2.0 + attempt * 0.5) + random.random() * 2
        print("   ... retry %d (wait %.1fs)" % (attempt, wait), flush=True)
        time.sleep(wait)
    return False


def main():
    result = []
    t_cursor = 0.0
    for idx, (sid, text, pause) in enumerate(LINES):
        media = os.path.join(OUT, "%02d-%s.mp3" % (idx, sid))
        subs = os.path.join(OUT, "%02d-%s.srt" % (idx, sid))
        rate, pitch = RATE, PITCH
        if sid == "cat":
            rate, pitch = "-16%", "-9Hz"
        dur = duration(media)
        if not (dur > 1.0 and os.path.exists(subs)):
            print("[%s] generate" % sid, flush=True)
            ok = gen(text, media, subs, rate, pitch)
            if not ok:
                print("FAILED:", sid, flush=True)
                sys.exit(1)
            dur = duration(media)
        else:
            print("[%s] cached %.2fs" % (sid, dur), flush=True)
        result.append({
            "id": sid,
            "text": text,
            "file": os.path.relpath(media, ROOT).replace("\\", "/"),
            "start": round(t_cursor, 3),
            "dur": round(dur, 3),
            "end": round(t_cursor + dur, 3),
            "pause": pause,
        })
        t_cursor += dur + pause
        print("   %.2fs" % dur, flush=True)

    meta = {"voice": VOICE, "total": round(t_cursor, 3), "lines": result}
    dst = os.path.join(ROOT, "build", "video", "vo.json")
    with open(dst, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    print("TOTAL %.2fs -> %s" % (t_cursor, dst), flush=True)


if __name__ == "__main__":
    main()
