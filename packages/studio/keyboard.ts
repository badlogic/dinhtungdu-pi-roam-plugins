// Whether an on-screen keyboard takes room from the page. Where it lies over the page instead (an iPhone), what is under
// it stays as it is: taking it away would only move the field that is written in.
import { useEffect, useState } from "react";

/** More than a browser's own bar coming and going, less than any keyboard. */
const KEYBOARD = 150;

export function useKeyboardTakesRoom(): boolean {
	const [up, setUp] = useState(false);
	useEffect(() => {
		// The tallest at this width: a phone turned has another.
		let width = 0;
		let tallest = 0;
		const measure = () => {
			if (innerWidth !== width) tallest = 0;
			width = innerWidth;
			tallest = Math.max(tallest, innerHeight);
			setUp(innerHeight < tallest - KEYBOARD);
		};
		measure();
		addEventListener("resize", measure);
		return () => removeEventListener("resize", measure);
	}, []);
	return up;
}
