type Update = (o?: { reset?: boolean; invalidateAll?: boolean }) => Promise<void>;

/** For `use:enhance`: save in the background, leaving what is on screen as it is. */
export const saveQuietly =
	() =>
	({ update }: { update: Update }) =>
		update({ reset: false, invalidateAll: false });
