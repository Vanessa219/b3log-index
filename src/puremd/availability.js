(() => {
    "use strict";

    const providers = [
        {id: "alipay", currency: "CNY", region: "CN", sign: "¥", initial: 128},
        {id: "paypal", currency: "USD", region: "GLOBAL", sign: "US$", initial: 32}
    ];
    const notice = document.getElementById("availability");
    const refresh = document.getElementById("refresh-prices");
    let copy;
    let regions;
    let timer;
    let hasPublishedPrices = false;
    let request;
    let failed = false;

    function valid(batch, expected) {
        if (!batch || batch.provider !== expected.id || batch.currency !== expected.currency ||
            batch.region !== expected.region || !Number.isSafeInteger(batch.available)) return false;
        if (batch.state === "paused") return batch.available === 0;
        if (!Number.isSafeInteger(batch.amount) || batch.amount <= 0 ||
            !Number.isSafeInteger(batch.quota) || batch.quota <= 0) return false;
        if (batch.state === "available") return batch.available > 0 && batch.available <= batch.quota;
        return ["reserved", "sold_out"].includes(batch.state) && batch.available === 0;
    }

    function stock(batch) {
        if (batch.state === "reserved") return copy.reserved;
        if (batch.state === "sold_out") return copy.soldOut;
        if (batch.state === "paused") return copy.paused;
        return copy.stock.replace("{count}", batch.available).replace("{total}", batch.quota);
    }

    function display() {
        if (!copy) return;
        for (const [i, info] of providers.entries()) {
            const card = document.getElementById(info.id);
            const batch = regions?.[i];
            const price = batch ? batch.amount / 100 : info.initial;
            card.querySelector("strong").textContent = batch?.state === "paused" || failed ? "—" :
                info.sign + (Number.isInteger(price) ? price : price.toFixed(2));
            card.querySelector(".price-limit").textContent = batch ? stock(batch) : "";
        }
        const next = failed ? copy.priceUnavailable : regions ? copy.finalPrice : copy.earlyBird;
        if (notice.textContent !== next) notice.textContent = next;
        refresh.hidden = !regions && !failed;
    }

    async function load() {
        clearTimeout(timer);
        request?.abort();
        request = undefined;
        if (document.hidden || location.protocol === "file:") return;
        const current = new AbortController();
        request = current;
        refresh.disabled = true;
        const timeout = setTimeout(() => current.abort(), 8000);
        try {
            const response = await fetch("./api/v1/availability", {
                cache: "no-store", credentials: "omit", redirect: "error", signal: current.signal
            });
            if (current !== request) return;
            if (response.status === 404 && !hasPublishedPrices) {
                failed = false;
                return;
            }
            if (!response.ok) throw new Error("Unavailable");
            const data = await response.json();
            if (data.environment !== "production" || !Array.isArray(data.regions) || data.regions.length !== 2) {
                throw new Error("Unexpected inventory");
            }
            const next = providers.map(info => data.regions.find(row => row.provider === info.id));
            if (!next.every((batch, i) => valid(batch, providers[i]))) throw new Error("Invalid quote");
            if (current === request) {
                regions = next;
                hasPublishedPrices = true;
                failed = false;
            }
        } catch {
            if (current === request) {
                regions = undefined;
                failed = true;
            }
        } finally {
            clearTimeout(timeout);
            if (current === request) {
                request = undefined;
                refresh.disabled = false;
                display();
                if (!document.hidden) timer = setTimeout(load, 60000);
            }
        }
    }

    document.addEventListener("languagechange", event => {
        copy = event.detail;
        display();
    });
    document.addEventListener("visibilitychange", load);
    refresh.addEventListener("click", load);
    void load();
})();
