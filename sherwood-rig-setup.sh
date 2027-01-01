#!/usr/bin/env bash
# The Sherwood Forge's rigging machine (api/sherwood-rig.mjs): the packages a rig needs, in a vercel/sandbox/ubuntu sandbox, then a
# snapshot of it is what every character starts from. Nothing of the art or of the steps themselves is in here: the kit comes sealed
# through the Forge's own store (kit.tgz.00 ..). Its own machine: the Rebel / NPC Forge's worker is not touched.
set -eo pipefail
S=/vercel/sandbox; cd $S; export DEBIAN_FRONTEND=noninteractive
echo "== kit"; cat kit.tgz.* > kit.tgz; echo "$1  kit.tgz" | sha256sum -c -; mkdir -p kitroot; tar xzf kit.tgz -C kitroot --strip-components=1; rm -f kit.tgz kit.tgz.*
echo "== system libs"; apt-get update -qq; apt-get install -y -qq curl ca-certificates libx11-6 libxrender1 libxfixes3 libxi6 libxkbcommon0 libxext6 libsm6 libice6 libgl1 libglx0 libgomp1 >/dev/null
echo "== python"; if ! command -v uv >/dev/null; then curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR=/usr/local/bin sh >/dev/null; fi
uv venv -q --python 3.13 venv; uv pip install -q --python venv/bin/python -r kitroot/requirements.txt
echo "== paths"; bash kitroot/links.sh
echo "== self test"; bash kitroot/selftest.sh
echo ready > READY; echo "== done"
