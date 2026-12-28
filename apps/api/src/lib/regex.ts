// Escapes user input so it is matched literally inside a RegExp. Without this, a search string such as
// "(a+)+$" would run as a pattern and could make queries extremely slow.
export const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Case-insensitive "contains" matcher for user-supplied search text.
export const containsInsensitive = (value: string) => new RegExp(escapeRegex(value.trim()), "i");
