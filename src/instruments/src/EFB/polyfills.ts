/**
 * Coherent GT (MSFS 2020) does not implement Promise.prototype.finally (ES2018).
 * Parts of the Working Title SDK bundled into this gauge call it, so provide a
 * spec-compliant fallback before any other module runs.
 */
if (typeof Promise !== "undefined" && !Promise.prototype.finally) {
    // eslint-disable-next-line no-extend-native
    Promise.prototype.finally = function <T>(this: Promise<T>, callback: () => void | Promise<void>): Promise<T> {
        const P = this.constructor as PromiseConstructor;
        return this.then(
            (value) =>
                P.resolve(callback()).then(() => value),
            (reason) =>
                P.resolve(callback()).then(() => {
                    throw reason;
                })
        );
    };
}

export {};
