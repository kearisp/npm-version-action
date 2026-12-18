import {JsonEditor, FileSystem} from "@wocker/helpers";
import {PACKAGE_FILE} from "../env.js";


type JSONPath = Exclude<Parameters<JsonEditor<object>["set"]>[0], string>;
type ModificationOptions = NonNullable<Parameters<JsonEditor<object>["set"]>[2]>;
type FormattingOptions = NonNullable<ModificationOptions["formattingOptions"]>;

export abstract class PackageJson extends JsonEditor<PackageJson.Structure> {
    protected readonly formatting: FormattingOptions;

    public constructor(content: string) {
        super(content);

        const indent = /^[ \t]+(?=")/m.exec(content)?.[0] || "    ";

        this.formatting = {
            insertSpaces: !indent.includes("\t"),
            tabSize: indent.includes("\t") ? 1 : indent.length,
            eol: content.includes("\r\n") ? "\r\n" : "\n"
        };
    }

    public get name() {
        return this.get(["name"]);
    }

    public get version() {
        return this.get(["version"]);
    }

    public set version(version: string) {
        this.set(["version"], version);
    }

    public set(key: string | JSONPath, value: any, options?: ModificationOptions): void {
        super.set(key, value, options || {formattingOptions: this.formatting});
    }

    public abstract save(): void;

    public static make(fs: FileSystem): PackageJson {
        if(!fs.exists(PACKAGE_FILE)) {
            throw new Error(`File not found: ${fs.path(PACKAGE_FILE)}`);
        }

        return new class extends PackageJson {
            public save(): void {
                fs.writeFile(PACKAGE_FILE, this.toString());
            }
        }(fs.readFile(PACKAGE_FILE).toString());
    }
}

export namespace PackageJson {
    export type Dependencies = Record<string, string>;

    export type Structure = {
        name?: string;
        version?: string;
        dependencies?: Dependencies;
        devDependencies?: Dependencies;
        peerDependencies?: Dependencies;
        overrides?: Record<string, string | Dependencies>;
    };
}
