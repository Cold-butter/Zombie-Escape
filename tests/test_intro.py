"""v13: the terminal intro shows every word of the backstory exactly, never crashes without a sound card, and can be skipped."""
import io, os, sys, contextlib, builtins
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import intro


def render(raw):
    """Apply backspaces the way a terminal would, so flickers that were erased disappear."""
    out = []
    for ch in raw:
        if ch == "\b":
            if out: out.pop()
        elif ch != "\a":
            out.append(ch)
    return "".join(out)


def run(answers, monkeypatch):
    it = iter(answers)
    monkeypatch.setattr(builtins, "input", lambda prompt="": next(it))
    monkeypatch.setattr(intro, "clear", lambda: None)
    monkeypatch.setattr(intro.time, "sleep", lambda t: None)
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        intro.run_intro()
    return render(buf.getvalue())


def test_every_word_survives_the_static(monkeypatch):
    text = run(["y", "", "", ""], monkeypatch)
    flat = " ".join(l.strip("| ").strip() for l in text.splitlines())
    for part in intro.PARTS:
        for word in part["text"].split():
            assert word in flat, word
        assert part["title"] in text
    assert "[SIGNAL UNSTABLE]" in text and "[CARRIER LOST]" in text


def test_skip_and_no_keyboard(monkeypatch):
    assert "skipped" in run(["n", "s"], monkeypatch)
    def eof(prompt=""): raise EOFError
    monkeypatch.setattr(builtins, "input", eof)
    monkeypatch.setattr(intro, "clear", lambda: None)
    with contextlib.redirect_stdout(io.StringIO()):
        intro.run_intro()          # no crash without a keyboard


def test_no_sound_device_never_crashes(monkeypatch):
    class Broken:
        @staticmethod
        def Beep(f, ms): raise RuntimeError("no audio")
    monkeypatch.setattr(intro, "winsound", Broken)
    s = intro.Settings()
    intro.chime(s); intro.ebs_alarm(s, long=True); intro.static_click(s)
