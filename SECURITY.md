# Security

## Reporting a vulnerability

Please report security problems **privately**, not in a public issue:

1. Open the repository's [Security and quality tab](https://github.com/TheGhostOfSmittyWerbenjagermanjensen/Mask-Studio/security)
   (named "Security" in some places).
2. Click **Report a vulnerability**.
3. Describe the problem. The report reaches only the maintainer.

A useful report says:

- What an attacker could do, and what they need for it (for example a crafted image or mask file, or a web page
  open in the same browser while the server is running).
- The steps to reproduce it.
- The versions: Mask Studio (the badge at the top of the README), the browser, and Python.

This is a one-person project, so there is no guaranteed response time. Reports are read, and a fix or an answer
follows as soon as it can.

## Supported versions

Only the latest version gets fixes. Please check that the problem still exists there before you report it.

## What counts

Mask Studio runs on your own computer. The page reads and writes files in the folder you open; the optional
server (`mask_studio_server.py`) listens on `127.0.0.1` only, hands the page a token, and serves and writes
files inside the open folder only. SAM runs in a helper process the server starts, reachable only from the
server. Things worth reporting:

- A request that makes the server read, write or delete a file outside the open folder, or anything other than
  an image or a mask.
- A way for another web page or another origin to use the folder or set-up routes (`/api/...`) without the
  token, or to read the token.
- An image, mask or settings file that makes the page or the server run code.
- A personal file path or other private detail that ends up in a saved mask or in a request that leaves the
  computer.

Not in scope: someone who can already run programs on your computer, and starting the server with `--host` set
to a non-local address, which exposes it to your network by your own choice.
