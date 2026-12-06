/**
 * A small, global hold counter for the page loader. A page can keep the loader
 * on screen while it prepares something the first paint must not show, such as
 * the accent colour derived from artwork.
 */
class PageLoader {
	holds = $state(0);

	get isHeld() {
		return this.holds > 0;
	}

	hold() {
		this.holds += 1;
	}

	release() {
		this.holds = Math.max(0, this.holds - 1);
	}
}

export const pageLoader = new PageLoader();
