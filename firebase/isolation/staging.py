"""Generate the temporary, owner-only staging preview policy. No deployment."""

from pathlib import Path

STRICT = Path(__file__).resolve().parents[1] / "firestore.rules"
END = "    }\n  }\n}\n"
TRANSITION = """
      // Earlier staging builds stored v3 at main. Allow a verbatim move only.
      // Neither a v3 marker nor its revision, time or contents may change here.
      function preview() {
        return request.auth.token.aud in ['song-leader-staging', 'demo-song-leader'];
      }

      allow get: if owner() && preview() && name == 'main'
        && resource != null && !exists(current()) && validV3(resource.data, resource.data);
      allow create: if owner() && preview() && name == 'v3'
        && exists(legacy()) && !existsAfter(legacy())
        && get(legacy()).data == request.resource.data
        && validV3(request.resource.data, request.resource.data);
      allow delete: if owner() && preview() && name == 'main'
        && resource != null && validV3(resource.data, resource.data)
        && !exists(current()) && existsAfter(current())
        && getAfter(current()).data == resource.data;
"""


def transition(strict):
    if not strict.endswith(END) or "function preview()" in strict:
        raise ValueError("Unexpected policy structure")
    return strict.removesuffix(END) + TRANSITION + END


if __name__ == "__main__":
    print(transition(STRICT.read_text()), end="")
