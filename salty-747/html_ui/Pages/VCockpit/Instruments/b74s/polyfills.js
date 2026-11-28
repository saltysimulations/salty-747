/*
 * Salty Simulations - Coherent GT compatibility polyfills.
 *
 * The Coherent GT engine used by MSFS 2020 does not implement
 * Promise.prototype.finally (ES2018). The Working Title SDK bundled into the
 * MFD/CDU instruments calls it while constructing the weight & balance
 * manager. When that throws, the CDU never initializes, never creates the FMS
 * flight plan, and every WT display (PFD/MFD/EICAS) waits forever for that
 * plan and stays black.
 *
 * This file is imported before the instrument bundles in WTB748_CDU.html and
 * WTB748_MFD.html. The CDU bundle also carries the same polyfill inline as a
 * safety net in case it is ever rebuilt from an upstream source.
 */
(function () {
    try {
        if (typeof Promise !== "undefined" && !Promise.prototype.finally) {
            Promise.prototype.finally = function (callback) {
                var P = this.constructor || Promise;
                return this.then(
                    function (value) {
                        return P.resolve(callback()).then(function () {
                            return value;
                        });
                    },
                    function (reason) {
                        return P.resolve(callback()).then(function () {
                            throw reason;
                        });
                    }
                );
            };
        }
    } catch (e) {
        // Never let a polyfill failure break the instrument.
    }
})();
