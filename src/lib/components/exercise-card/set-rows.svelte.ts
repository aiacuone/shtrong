/** Things only one set row of a card shows at a time. */
export class SetRows {
	/** Set swiped open to show Delete. */
	openSwipe = $state<string | null>(null);
	/** Set that was ticked without reps. */
	needReps = $state<string | null>(null);
	shake = $state<string | null>(null);
	/** Set whose rating was just changed, with the new rating. */
	rateTip = $state<{ id: string; rating: number | null } | null>(null);

	#needTimer: ReturnType<typeof setTimeout> | undefined;
	#tipTimer: ReturnType<typeof setTimeout> | undefined;

	askForReps(id: string) {
		this.shake = id;
		setTimeout(() => (this.shake = null), 450);
		this.needReps = id;
		clearTimeout(this.#needTimer);
		this.#needTimer = setTimeout(() => (this.needReps = null), 4000);
	}

	showRating(id: string, rating: number | null) {
		this.rateTip = { id, rating };
		clearTimeout(this.#tipTimer);
		this.#tipTimer = setTimeout(() => (this.rateTip = null), 1500);
	}

	closeOutside = (e: PointerEvent) => {
		if (this.openSwipe && !(e.target instanceof Element && e.target.closest('.swipe.moved'))) this.openSwipe = null;
	};
}
