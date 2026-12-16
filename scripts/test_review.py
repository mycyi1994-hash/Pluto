import unittest
from review import TRACKS, PANEL, blank, route


def sample():
    book = blank()
    for name, (_, limits, _) in TRACKS.items():
        track = book[name]
        for stage in track["stages"].values():
            stage.update(owner="builder", evidence="fixture")
        track["rounds"].append(dict(reviewer="reviewer", revision="test", feedback="fixture",
                                    return_to=None, scores=limits.copy()))
    book["panel"].append(dict(reviewer="panel", revision="test", evidence="fixture",
                              scores=PANEL.copy(), feedback="fixture", return_to=None))
    return book


class Handoffs(unittest.TestCase):
    def test_missing_evidence_stops_early(self):
        self.assertTrue(route(blank())[1].startswith("engineering/product"))

    def test_both_cutoffs_and_feedback(self):
        book = sample()
        dev = book["engineering"]["rounds"][0]
        ux = book["design"]["rounds"][0]
        dev["scores"]["safety"] = 35
        self.assertNotIn("design", route(book)[0])
        dev["scores"]["safety"] = 36
        ux["scores"]["mobile"] = 12
        self.assertTrue(route(book)[1].startswith("design/usability"))
        ux["scores"]["mobile"] = 13
        self.assertIsNone(route(book)[1])
        ux["return_to"] = "interaction"
        self.assertTrue(route(book)[1].startswith("design/interaction"))

    def test_no_self_review_or_invalid_scores(self):
        for patch in ({"reviewer": "Builder"}, {"scores": {"mobile": 101}}, {"return_to": "unknown"}):
            book = sample()
            book["design"]["rounds"][0].update(patch)
            with self.assertRaises(ValueError):
                route(book)

    def test_panel_feedback_can_reopen_engineering(self):
        book = sample()
        book["panel"][-1]["return_to"] = "engineering"
        self.assertTrue(route(book)[1].startswith("engineering "))


if __name__ == "__main__":
    unittest.main()
