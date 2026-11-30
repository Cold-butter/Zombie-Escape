"""Tiny helpers for writing the 5-day scenarios."""


def O(letter, text, rating, inj, dmg, hours, fx, why, looks="", mg=None, flag=None, requires=None):
    return {"letter": letter, "text": text, "rating": rating, "injury": inj, "damage": dmg, "hours": hours, "fx": fx,
            "why": why, "looks": looks, "minigame": mg, "flag": flag, "requires": requires}


def S(sid, day, time, title, stop, text, options, trigger=None, delay=None):
    return {"id": sid, "day": day, "time": time, "title": title, "stop": stop, "text": text, "options": options,
            "trigger": trigger, "delay": delay}


def R(code, name, start, end, companion, rival, premise, flags, main, detours, callbacks):
    return {"code": code, "name": name, "start": start, "end": end, "companion": companion, "rival": rival,
            "premise": premise, "flags": flags, "main": main, "detours": detours, "callbacks": callbacks}
