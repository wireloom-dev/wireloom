# WP-304: CI keeps the conformance report

Status: done
Requested by: agent-304 on 2026-12-24
Blocks: US-304-02, "produces the report as an artefact". The suite runs in `pnpm verify` and writes the report; only the upload is missing.

## Need

`pnpm verify` runs the conformance suite on Chromium and writes `dist/conformance-report/report.md` and `report.json`. On a hosted runner both are gone when the job ends, and a failure is when somebody needs them.

## Smallest change that would work

`.github/workflows/ci.yml`, in the job `verify`:

```diff
       - run: pnpm verify
+      - if: ${{ !cancelled() }}
+        uses: actions/upload-artifact@v4
+        with:
+          name: conformance-report-${{ matrix.os }}
+          path: dist/conformance-report/
+          if-no-files-found: ignore
```

Not run on GitHub: there is no hosted repository. The file passes prettier.

## Alternatives considered

- Append the Markdown to `$GITHUB_STEP_SUMMARY`, as the job `bench` does: the report is larger than a page of the run should be, and it leaves out the JSON.
- Do nothing: the list of the reporter names the scenario that failed, and somebody has to run it again to see the values.

## Meanwhile

The report is written with every run of the suite.

## Outcome

Accepted 2026-12-24. Applied as proposed. No hosted repository has run it yet.

Done, checked in the review of WP-310: see `.github/workflows/ci.yml`.
