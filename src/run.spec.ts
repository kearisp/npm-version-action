import {describe, it, expect, beforeEach, vi} from "vitest";
import {vol} from "memfs";
import * as core from "@actions/core";
import {getExecOutput} from "@actions/exec";
import {FileSystem} from "@wocker/helpers";
import {run} from "./run.js";


vi.mock("@actions/core", () => ({
    getInput: vi.fn(),
    info: vi.fn()
}));

vi.mock("@actions/exec", () => ({
    getExecOutput: vi.fn()
}));

type Registry = Record<string, {
    versions?: string[];
    distTags?: Record<string, string>;
}>;

const PKG = "@wocker/core";

const setup = (inputs: Record<string, string>, registry: Registry, pkg: object | null) => {
    vi.mocked(core.getInput).mockImplementation((name) => inputs[name] || "");
    vi.mocked(getExecOutput).mockImplementation(async (_command, args = []) => {
        const info = registry[args[1]];

        if(!info) {
            return {
                exitCode: 1,
                stdout: JSON.stringify({error: {code: "E404", summary: "Not Found"}}),
                stderr: "npm error code E404"
            };
        }

        return {
            exitCode: 0,
            stdout: JSON.stringify([{
                versions: info.versions || Object.values(info.distTags || {}),
                "dist-tags": info.distTags || {}
            }], null, 2) + "\n",
            stderr: ""
        };
    });

    if(pkg) {
        vol.fromJSON({"package.json": JSON.stringify(pkg, null, 4) + "\n"}, process.cwd());
    }
};

const fs = new FileSystem(process.cwd(), vol as any);

const readPkg = () => JSON.parse(vol.readFileSync(`${process.cwd()}/package.json`, "utf8") as string);

describe("run", () => {
    beforeEach(() => {
        vol.reset();
        vi.clearAllMocks();
    });

    it("requires tag or dependencies", async () => {
        setup({}, {}, {name: PKG, version: "1.0.0"});

        await expect(run(fs)).rejects.toThrow("Nothing to do: provide tag and/or dependencies");
    });

    it("fails when package.json is missing", async () => {
        setup({tag: "beta"}, {}, null);

        await expect(run(fs)).rejects.toThrow(`File not found: ${process.cwd()}/package.json`);
    });

    describe("version", () => {
        it.each([
            {versions: [], expected: "1.0.1-beta.0"},
            {versions: ["1.0.0-beta.0"], expected: "1.0.1-beta.0"},
            {versions: ["1.0.1-beta.0"], expected: "1.0.1-beta.1"},
            {versions: ["1.0.0", "1.0.1-beta.0", "1.0.1-beta.1"], expected: "1.0.1-beta.2"},
            {versions: ["1.0.1-beta.9", "1.0.1-beta.10"], expected: "1.0.1-beta.11"},
            {versions: ["1.0.1-alpha.3", "1.0.1-betaX5"], expected: "1.0.1-beta.0"}
        ])("changes version 1.0.1 -> $expected", async ({versions, expected}) => {
            setup({tag: "beta"}, {[PKG]: {versions}}, {name: PKG, version: "1.0.1"});

            await run(fs);

            expect(readPkg().version).toBe(expected);
            expect(core.info).toHaveBeenCalledWith(`NPM version changed: 1.0.1 -> ${expected}.`);
        });

        it("starts from 0 when package is not published", async () => {
            setup({tag: "beta"}, {}, {name: PKG, version: "1.0.1"});

            await run(fs);

            expect(readPkg().version).toBe("1.0.1-beta.0");
        });

        it("passes registry-url to npm", async () => {
            setup({tag: "beta", "registry-url": "https://npm.pkg.github.com"}, {[PKG]: {}}, {name: PKG, version: "1.0.1"});

            await run(fs);

            expect(getExecOutput).toHaveBeenCalledWith(
                "npm",
                ["view", PKG, "versions", "dist-tags", "--json", "--registry", "https://npm.pkg.github.com"],
                expect.anything()
            );
        });

        it("fails when version is missing", async () => {
            setup({tag: "beta"}, {}, {name: PKG});

            await expect(run(fs)).rejects.toThrow("Version field is missing in package.json");
        });

        it("fails when registry request fails", async () => {
            setup({tag: "beta"}, {}, {name: PKG, version: "1.0.1"});
            vi.mocked(getExecOutput).mockResolvedValue({exitCode: 1, stdout: "", stderr: "npm error code ECONNRESET"});

            await expect(run(fs)).rejects.toThrow(`Failed to fetch package info for ${PKG}: npm error code ECONNRESET`);
        });
    });

    describe("dependencies", () => {
        it("queries registry once per dependency", async () => {
            setup({dependencies: PKG}, {[PKG]: {distTags: {latest: "1.0.0"}}}, {dependencies: {[PKG]: "^1.0.0"}});

            await run(fs);

            expect(getExecOutput).toHaveBeenCalledTimes(1);
            expect(getExecOutput).toHaveBeenCalledWith("npm", ["view", PKG, "versions", "dist-tags", "--json"], expect.anything());
        });

        it("uses explicit dependencies-tag", async () => {
            setup({dependencies: PKG, "dependencies-tag": "beta"}, {
                [PKG]: {distTags: {latest: "1.0.5", beta: "1.0.6-beta.2", next: "1.0.6-next.9"}}
            }, {dependencies: {[PKG]: "^1.0.6"}});

            await run(fs);

            expect(readPkg().dependencies[PKG]).toBe("^1.0.6-beta.2");
        });

        it("skips when explicit tag does not exist", async () => {
            setup({dependencies: PKG, "dependencies-tag": "rc"}, {
                [PKG]: {distTags: {latest: "1.0.5", beta: "1.0.6-beta.2"}}
            }, {dependencies: {[PKG]: "^1.0.6"}});

            await run(fs);

            expect(readPkg().dependencies[PKG]).toBe("^1.0.6");
        });

        it("resolves tag from dist-tags when tag is omitted", async () => {
            setup({dependencies: PKG}, {
                [PKG]: {distTags: {latest: "1.9.0", beta: "1.9.1-beta.0", gamma: "2.0.0-gamma.3"}}
            }, {dependencies: {[PKG]: "^2.0.0"}});

            await run(fs);

            expect(readPkg().dependencies[PKG]).toBe("^2.0.0-gamma.3");
        });

        it("does not use own tag for dependencies", async () => {
            setup({tag: "beta", dependencies: PKG}, {
                "my-package": {versions: []},
                [PKG]: {distTags: {latest: "1.0.0", dev: "1.1.0-dev.4"}}
            }, {name: "my-package", version: "2.0.0", dependencies: {[PKG]: "^1.1.0"}});

            await run(fs);

            const pkg = readPkg();
            expect(pkg.version).toBe("2.0.0-beta.0");
            expect(pkg.dependencies[PKG]).toBe("^1.1.0-dev.4");
        });

        it("picks the highest matching prerelease", async () => {
            setup({dependencies: PKG}, {
                [PKG]: {distTags: {latest: "1.0.0", beta: "1.1.0-beta.1", next: "1.1.0-beta.3"}}
            }, {dependencies: {[PKG]: "1.1.0"}});

            await run(fs);

            expect(readPkg().dependencies[PKG]).toBe("^1.1.0-beta.3");
        });

        it("resolves tag separately for each key", async () => {
            setup({dependencies: PKG}, {
                [PKG]: {distTags: {latest: "0.9.0", alpha: "0.9.1-alpha.1", beta: "1.0.0-beta.4"}}
            }, {
                peerDependencies: {[PKG]: "~0.9.1"},
                devDependencies: {[PKG]: "1.0.0"}
            });

            await run(fs);

            const pkg = readPkg();
            expect(pkg.peerDependencies[PKG]).toBe("^0.9.1-alpha.1");
            expect(pkg.devDependencies[PKG]).toBe("^1.0.0-beta.4");
        });

        it("does not touch already released dependency", async () => {
            setup({dependencies: PKG}, {[PKG]: {distTags: {latest: "3.1.0"}}}, {dependencies: {[PKG]: "^3.0.0"}});

            await run(fs);

            expect(readPkg().dependencies[PKG]).toBe("^3.0.0");
        });

        it("skips when no prerelease matches dependency version", async () => {
            setup({dependencies: PKG}, {
                [PKG]: {distTags: {latest: "1.0.0", beta: "1.0.1-beta.0"}}
            }, {dependencies: {[PKG]: "^1.0.2"}});

            await run(fs);

            expect(readPkg().dependencies[PKG]).toBe("^1.0.2");
        });

        it("skips when dependency is not in registry", async () => {
            setup({dependencies: PKG}, {}, {dependencies: {[PKG]: "^1.0.0"}});

            await run(fs);

            expect(readPkg().dependencies[PKG]).toBe("^1.0.0");
        });

        it("replaces when there is no latest tag", async () => {
            setup({dependencies: PKG}, {[PKG]: {distTags: {alpha: "0.0.1-alpha.0"}}}, {dependencies: {[PKG]: "0.0.1"}});

            await run(fs);

            expect(readPkg().dependencies[PKG]).toBe("^0.0.1-alpha.0");
        });

        it("sets overrides", async () => {
            setup({dependencies: `${PKG}: @wocker/testing  @wocker/utils`}, {
                [PKG]: {distTags: {latest: "1.0.5", beta: "1.0.6-beta.2"}}
            }, {dependencies: {[PKG]: "^1.0.6"}, overrides: {"@wocker/utils": {other: "1.0.0"}}});

            await run(fs);

            expect(readPkg().overrides).toEqual({
                "@wocker/utils": {other: "1.0.0", [PKG]: "^1.0.6-beta.2"},
                "@wocker/testing": {[PKG]: "^1.0.6-beta.2"}
            });
        });

        it("handles multiple dependencies with own overrides", async () => {
            setup({
                dependencies: [
                    "@wocker/core: @wocker/testing @wocker/docker-module",
                    "",
                    "  @wocker/docker-module: @wocker/testing  ",
                    "@wocker/testing"
                ].join("\n")
            }, {
                "@wocker/core": {distTags: {latest: "1.0.0", beta: "1.0.1-beta.3"}},
                "@wocker/docker-module": {distTags: {latest: "0.1.0", beta: "0.2.0-beta.1"}},
                "@wocker/testing": {distTags: {latest: "1.0.0", beta: "1.0.1-beta.0"}}
            }, {
                dependencies: {
                    "@wocker/core": "^1.0.1",
                    "@wocker/docker-module": "^0.2.0"
                },
                devDependencies: {
                    "@wocker/testing": "^1.0.1"
                }
            });

            await run(fs);

            const pkg = readPkg();
            expect(pkg.dependencies).toEqual({
                "@wocker/core": "^1.0.1-beta.3",
                "@wocker/docker-module": "^0.2.0-beta.1"
            });
            expect(pkg.devDependencies["@wocker/testing"]).toBe("^1.0.1-beta.0");
            expect(pkg.overrides).toEqual({
                "@wocker/testing": {
                    "@wocker/core": "^1.0.1-beta.3",
                    "@wocker/docker-module": "^0.2.0-beta.1"
                },
                "@wocker/docker-module": {
                    "@wocker/core": "^1.0.1-beta.3"
                }
            });
        });

        it("keeps formatting", async () => {
            setup({dependencies: PKG}, {[PKG]: {distTags: {beta: "1.0.0-beta.0"}}}, null);
            const source = '{\n  "name": "x",\n  "dependencies": {\n    "@wocker/core": "1.0.0"\n  }\n}\n';
            vol.fromJSON({"package.json": source}, process.cwd());

            await run(fs);

            expect(vol.readFileSync(`${process.cwd()}/package.json`, "utf8"))
                .toBe(source.replace('"1.0.0"', '"^1.0.0-beta.0"'));
        });
    });
});
