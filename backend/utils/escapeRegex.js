// Escapes user input so it is matched literally inside a RegExp.
// Without this, a search string such as "(a+)+$" is run as a pattern and can make queries extremely slow.
export const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
