export type ToastKind = 'ok' | 'error';

export type ToastAction = { label: string; run: () => void };

export const toastState = $state({
	message: '',
	kind: 'ok' as ToastKind,
	action: null as ToastAction | null
});

let timer: ReturnType<typeof setTimeout> | undefined;

export function toast(message: string, kind: ToastKind = 'ok', action: ToastAction | null = null) {
	toastState.message = message;
	toastState.kind = kind;
	toastState.action = action;
	clearTimeout(timer);
	timer = setTimeout(() => {
		toastState.message = '';
		toastState.action = null;
	}, action ? 8000 : 4200);
}

const ERROR_KEYS = ['error', 'importError', 'measureImportError'] as const;

export function toastFormError(data: unknown) {
	if (!data || typeof data !== 'object') return;
	const record = data as Record<string, unknown>;
	for (const key of ERROR_KEYS) {
		const value = record[key];
		if (typeof value === 'string' && value) {
			toast(value, 'error');
			return;
		}
	}
}
