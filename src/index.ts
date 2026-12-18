import * as core from "@actions/core";
import {run} from "./run.js";


try {
    await run();
}
catch(err) {
    core.setFailed(err instanceof Error ? err.message : String(err));
    process.exit(1);
}
