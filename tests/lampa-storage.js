// Lampa.Storage as Lampa 3.5 really behaves, not as a plain key-value map:
// get() parses JSON and keeps the parsed object, value() returns the text,
// remove() deletes nothing unless the field is a synchronized list.
module.exports = function createLampaStorage(initial) {
    const saved = new Map(Object.entries(initial || {}));
    let memory = {};
    const localStorage = {
        get length() { return saved.size; },
        key: (index) => Array.from(saved.keys())[index] ?? null,
        getItem: (key) => saved.has(key) ? saved.get(key) : null,
        setItem: (key, value) => { saved.set(key, String(value)); },
        removeItem: (key) => { saved.delete(key); }
    };
    const Storage = {
        get: function (name, empty) {
            let value = memory[name];
            if (value === undefined) value = localStorage.getItem(name);
            if (!value && value !== false && value !== 0) value = empty || '';
            if (value === 'true' || value === 'false') return value === 'true';
            if (value && typeof value === 'object') return value;
            if (/^\d+$/.test(value)) return parseInt(value, 10);
            if (/^[[{]/.test(value)) {
                try { value = JSON.parse(value); } catch (error) { /* stays text */ }
            }
            memory[name] = value;
            return value;
        },
        value: (name, empty) => localStorage.getItem(name) || empty || '',
        set: function (name, value) {
            memory[name] = value;
            localStorage.setItem(name, value && typeof value === 'object' ? JSON.stringify(value) : value);
        },
        remove: function () {}
    };
    return {
        Storage: Storage,
        localStorage: localStorage,
        keys: () => Array.from(saved.keys()),
        text: (key) => saved.get(key),
        restart: () => { memory = {}; }
    };
};
