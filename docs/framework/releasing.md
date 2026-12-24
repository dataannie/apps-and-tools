# Releasing the framework

The release manager (a human, see `docs/roles.md`) decides when to release and which version number to use. An agent prepares the release, a human merges it, and a workflow publishes it.

## Steps

1. Check the changelog. Read the `Unreleased` section of [`CHANGELOG.md`](CHANGELOG.md). Every merged framework pull request has a line there, because CI fails one that doesn't.
2. Pick the number. Use [versioning.md](versioning.md): major if anything changes what people or agents must do, or loosens a human control; minor for optional additions, and patch for fixes.
3. Prepare the release pull request. Create a Task for the release under the "Framework releases and upgrades" Feature, then ask an agent, for example "prepare release 1.3.0 for #NN". It runs:

    ```sh
    python tools/framework.py prepare-release 1.3.0
    ```

    That sets [`VERSION`](VERSION) and moves `Unreleased` under the new number with today's date. The agent then completes the 'Ways of working impact' block so it covers the whole release, and opens the pull request.
4. For a major release, the same pull request adds `docs/upgrades/v<major>.md`: the steps to adopt it, manual GitHub settings with links, and what to tell the team. Remove the release from `Upcoming`.
5. Review and merge. Merging is the go decision. The 'Framework release' workflow then tags `vX.Y.Z` and publishes a GitHub Release with that changelog section. Projects pick it up at their next weekly framework check.

Agents never merge the release pull request, push tags or publish releases themselves.

## If something goes wrong

- The workflow didn't publish. Check the run on the repo's Actions tab. You can rerun it, and it skips a version that is already released.
- A bad release went out. Don't delete or move the tag, because projects may already have an upgrade pull request for it. Release a patch that fixes it instead.
