// The icons Pi has none of, drawn as wide and as thick as its own: a clock face, and the signs of running and pausing.
export function ClockIcon() {
	return (
		<svg aria-hidden="true" fill="currentColor" viewBox="0 -960 960 960">
			<path d="M480-108q-77 0-145-29t-119-80q-51-51-80-119t-29-145q0-77 29-145t80-119q51-51 119-80t145-29q77 0 145 29t119 80q51 51 80 119t29 145q0 77-29 145t-80 119q-51 51-119 80t-145 29Zm0-72q125 0 212-88t87-212q0-125-87-212t-212-87q-125 0-212 87t-88 212q0 125 88 212t212 88Zm-36-300v-192h72v162l118 118-51 51-139-139Z" />
		</svg>
	);
}

export function PlayIcon() {
	return (
		<svg aria-hidden="true" fill="currentColor" viewBox="0 -960 960 960">
			<path d="M320-203v-554l435 277-435 277Zm72-277Zm0 146 229-146-229-146v292Z" />
		</svg>
	);
}

export function PauseIcon() {
	return (
		<svg aria-hidden="true" fill="currentColor" viewBox="0 -960 960 960">
			<path d="M528-204v-552h228v552H528Zm-324 0v-552h228v552H204Zm396-72h84v-408h-84v408Zm-324 0h84v-408h-84v408Z" />
		</svg>
	);
}
