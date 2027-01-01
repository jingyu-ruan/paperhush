# Self-hosting Paperhush

## Run locally with one command

From a trusted Git checkout with Python 3.9+ and Git on PATH, run the following from the project root.

```sh
python3 scripts/serve.py
```

Open [the reader](http://127.0.0.1:8080/) or [the design handbook](http://127.0.0.1:8080/design/). The server binds to loopback and uses a temporary, sample-only package. Ctrl+C removes that package. For your own writing follow the [local import guide](../README.md). Keep the generated library behind authentication.

## Deploy the sample to GitHub Pages

1. Fork the public repository. Keep private content out of the fork. Enable Actions and set Settings → Pages → Source to GitHub Actions.
2. In Actions select **Publish the sample reader** and **Run workflow** on main. After initial setup this is the single deployment action. Follow the deployment URL in the job summary.
3. Check the reader, language switcher and the design/ subdirectory. The sample must match dist/example.json.

For another static host, run `python3 scripts/package.py _site` in a clean checkout and upload only the newly created _site directory. The command refuses an existing destination. No database, credentials or third-party scripts are needed at runtime. To roll back, rebuild from a known good reviewed revision and replace the entire deployed directory.
