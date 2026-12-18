# kearisp/npm-version-action

[![Version](https://img.shields.io/badge/version-0.0.4-blue.svg)](https://github.com/kearisp/npm-version-action)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)

Prepares `package.json` for a prerelease publish:

- sets the package version to a prerelease one (`1.0.0` → `1.0.0-beta.N`) with an auto-incremented index;
- switches dependencies to their published prerelease versions and synchronizes `overrides`.

### Usage

```yaml
steps:
  - name: Setup beta version
    uses: kearisp/npm-version-action@v0
    with:
        tag: beta
        dependencies: |
            @wocker/core: @wocker/testing @wocker/docker-module
            @wocker/docker-module
            @wocker/testing
```

#### Inputs

| Input              | Required | Description                                                                                                                                                      |
|--------------------|----------|------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `tag`              | no*      | Prerelease tag for the package version. The version becomes `<version>-<tag>.<N>`.                                                                              |
| `dependencies`     | no*      | Dependencies to switch to prerelease versions, one per line. Optionally followed by `:` and a space-separated list of packages whose `overrides` get the same version. |
| `dependencies-tag` | no       | npm dist-tag for dependencies. If omitted, it is resolved for each dependency key from the package's dist-tags: the highest prerelease whose version starts with the dependency version is used. |
| `registry-url`     | no       | Registry to read published versions from. Defaults to the registry configured in `.npmrc` (e.g. by `actions/setup-node`).                                        |

\* At least one of `tag` or `dependencies` is required.

Published versions and dist-tags are read with `npm view`, so registry and auth settings from `.npmrc` are respected.

### Package version

The index `N` is the next one after the highest already published `<version>-<tag>.<N>`, starting from `0`.

- **Before**:
  ```json
  {
      "name": "package-name",
      "version": "1.0.0"
  }
  ```
- **After** (with `tag: beta` and `1.0.0-beta.0` already published):
  ```json
  {
      "name": "package-name",
      "version": "1.0.0-beta.1"
  }
  ```

### Dependencies

A dependency is replaced only when its version in `package.json` is greater than the published `latest`
and a prerelease that starts with that version exists. `dependencies`, `devDependencies` and `peerDependencies`
are processed. Overrides are set only when the dependency was replaced.

- **Before**:
  ```json
  {
      "dependencies": {
          "@wocker/core": "^1.0.1"
      }
  }
  ```
- **After** (with `dependencies: "@wocker/core: @wocker/testing"` and `1.0.1-beta.3` published):
  ```json
  {
      "dependencies": {
          "@wocker/core": "^1.0.1-beta.3"
      },
      "overrides": {
          "@wocker/testing": {
              "@wocker/core": "^1.0.1-beta.3"
          }
      }
  }
  ```

The formatting of `package.json` (indentation, line endings) is preserved.

### Migrating from `kearisp/npm-setup-deps-action`

Several `npm-setup-deps-action` steps become a single `dependencies` input:

```yaml
# Before
- uses: kearisp/npm-setup-deps-action@v0
  with:
      package: "@wocker/core"
      overrides: "@wocker/testing"
- uses: kearisp/npm-setup-deps-action@v0
  with:
      package: "@wocker/testing"

# After
- uses: kearisp/npm-version-action@v0
  with:
      tag: beta
      dependencies: |
          @wocker/core: @wocker/testing
          @wocker/testing
```

The `tag` input of `npm-setup-deps-action` corresponds to `dependencies-tag`.
