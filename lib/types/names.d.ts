/**
 * Names shared by every half of the plugin.
 *
 * One module so the tool name in the prompt, the reminder, and the tool
 * definition cannot drift, and so the route prefix has a single home.
 *
 * @module dsh-machine-tools/names
 */
/** The model-facing tool name. */
export declare const TOOL_NAME = "machine_tools";
/** The plugin name stamped on injected context and loader diagnostics. */
export declare const PLUGIN_NAME = "dsh-machine-tools";
/** The system-prompt section name. */
export declare const SECTION_NAME = "machine-tools:ledger";
/** Default HTTP route prefix for the sidebar dialog. */
export declare const ROUTE_PREFIX = "/machine-tools";
