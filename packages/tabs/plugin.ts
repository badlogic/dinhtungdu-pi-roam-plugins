// The maker of the plugin's names, in a module of its own that imports nothing of the plugin's.
import { plugin } from "@earendil-works/pi-roam/v1";

export const tabsPlugin = plugin("tung.tabs");

/** The Library app: every space and project, to open or make a tab. */
export const LibraryApp = tabsPlugin.app("library");
