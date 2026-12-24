// The arrow on every page.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { NextStep } from "./next.tsx";

export default defineFacet((_host, self) => {
	pageHold(self, NextStep);
});
