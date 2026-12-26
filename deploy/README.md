# Deploying

Pushing to `main` builds the image on GitHub (`.github/workflows/deploy.yml`) and switches https://sudoki.art to it.
If the new version isn't healthy, the server goes back to the old one and the GitHub run fails.

This folder is what the server needs to run the game. The server itself is set up by the `tech-hub` folder, whose
README covers rollbacks, logs, backups and adding sites. A change to `compose.yaml` isn't deployed by a push: copy it to
`/srv/sites/sudoku/` on the server and run `sudo site restart sudoku`.
