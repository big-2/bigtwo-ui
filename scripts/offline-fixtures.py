#!/usr/bin/env python3
"""Writes the offline Expert's model and test fixtures from the Python bot service.

Run with the bot service's Python, from anywhere:

    path/to/bigtwo-bot-svc/.venv/bin/python scripts/offline-fixtures.py path/to/bigtwo-bot-svc

The fixtures are what the service really does, so `npm test` shows whether the TypeScript copy still agrees.
"""

import json
import random
import sys
from collections import Counter
from pathlib import Path

if len(sys.argv) != 2:
    sys.exit(__doc__)
SERVICE = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(SERVICE / "src"))

import numpy as np  # noqa: E402

from bigtwo_bot_service.services import reviewer  # noqa: E402
from bigtwo_bot_service.strategist.playout import _Game, deal_hidden_cards, play_line, play_out  # noqa: E402
from bigtwo_bot_service.strategist.search import PlayerView  # noqa: E402
from bigtwo_bot_service.strategist.value_net import ValueNet, encode  # noqa: E402

ENGINE = Path(__file__).resolve().parent.parent / "src" / "offline" / "engine"
MODEL = SERVICE / "artifacts" / "models" / "balanced_v1.npz"


def as_json(view: PlayerView) -> dict:
    return json.loads(json.dumps({name: getattr(view, name) for name in PlayerView.__slots__}))


def new_game(rng: random.Random) -> _Game:
    deck = list(range(52))
    rng.shuffle(deck)
    hands = [sorted(deck[i * 13 : (i + 1) * 13]) for i in range(4)]
    return _Game(hands, [[] for _ in range(4)], rng.randrange(4), None, 0, plays=[0] * 4)


def write_model() -> None:
    """The weights as flat float32, layer by layer, which is what the kernel reads."""
    data = np.load(MODEL)
    layers = [data[f"{kind}{i}"].reshape(-1) for i in range(4) for kind in "wb"]
    np.concatenate(layers).astype("<f4").tofile(ENGINE / "expert.bin")


def write_play(net: ValueNet) -> None:
    """Positions from 60 games with the Expert's scores, and playouts from 20 of them."""
    rng = random.Random(7)
    positions, plays = [], []
    for number in range(60):
        game = new_game(rng)
        turn = 0
        while True:
            view = game.view()
            best = net.choose(view)
            scores = [round(float(x), 5) for x in net.scores(encode(view))]
            positions.append({"view": as_json(view), "best": best, "scores": scores})
            if number < 20 and turn == 8 and len(view.legal) > 1:
                tables = deal_hidden_cards(view, rng, 6)
                moves = view.legal[:2]
                outcomes = play_out(net, view, moves, tables)
                plays.append(
                    {
                        "view": as_json(view),
                        "moves": moves,
                        "tables": tables,
                        "outcomes": [
                            [[o.winner, o.cards_left, o.next_play_seat, o.winner_turns] for o in outcomes[move]]
                            for move in moves
                        ],
                        "line": play_line(net, view, moves[0], tables[0]),
                    }
                )
            game.apply(best if rng.random() < 0.8 else rng.choice(view.legal))
            if game.finished:
                break
            game.player = (game.player + 1) & 3
            turn += 1
    with open(ENGINE / "fixtures" / "play.json", "w") as out:
        # Every eighth position keeps the file small and still covers the whole of a game.
        json.dump({"positions": positions[::8], "plays": plays}, out, separators=(",", ":"))


def write_reviews() -> None:
    """Up to 3 turns of every kind of answer, each with the deals the real `compare` was given."""
    service = reviewer.ReviewerService(MODEL, playouts=30)
    net = service._net
    rng = random.Random(11)
    seen: Counter = Counter()
    cases: list[dict] = []
    deal, read = reviewer.deal_hidden_cards, reviewer._read

    class Position:
        sequence = 0

    class Request:
        review_id = "x"
        position = Position()

    for _ in range(700):
        if len(cases) >= 70:
            break
        game = new_game(rng)
        while True:
            view = game.view()
            made = net.choose(view)
            if len(view.legal) > 1 and rng.random() < 0.35:
                made = rng.choice(view.legal)
            if len(view.legal) > 1 and rng.random() < 0.2:
                saved = as_json(view)
                frozen = PlayerView(
                    hand=saved["hand"],
                    last=tuple(saved["last"]) if saved["last"] else None,
                    counts=saved["counts"],
                    legal=[tuple(move) for move in saved["legal"]],
                    unseen=saved["unseen"],
                    passes=saved["passes"],
                    played=[tuple(cards) for cards in saved["played"]],
                )
                same, other = service._other_move(frozen, made)
                tables = deal(frozen, rng, 30)
                outcomes = play_out(net, frozen, [made, other], tables)
                tag, _ = reviewer.explain(frozen, made, other, outcomes[made], outcomes[other])
                better = reviewer._clearly_better(outcomes[other], outcomes[made])
                worse = reviewer._clearly_better(outcomes[made], outcomes[other])
                key = ("same" if same else tag, better, worse)
                if seen[key] < 3:
                    seen[key] += 1
                    # The verdict and final wording, through the real compare() with these deals.
                    reviewer.deal_hidden_cards = lambda *_: tables
                    reviewer._read = lambda _: (frozen, made)
                    Position.sequence = len(cases)
                    answer = service.compare(Request())
                    reviewer.deal_hidden_cards, reviewer._read = deal, read
                    cases.append(
                        {
                            "view": saved,
                            "made": made,
                            "sameAsExpert": same,
                            "other": other,
                            "tables": tables,
                            "tag": tag,
                            "answer": answer.model_dump(),
                        }
                    )
            game.apply(made)
            if game.finished:
                break
            game.player = (game.player + 1) & 3
    with open(ENGINE / "fixtures" / "review.json", "w") as out:
        json.dump(cases, out, separators=(",", ":"))
    print(f"{len(cases)} reviews, {len(seen)} kinds of answer")


write_model()
write_play(ValueNet(MODEL))
write_reviews()
