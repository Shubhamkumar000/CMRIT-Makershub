import type { ComponentType } from "react";

// A menu icon: the Fluent colour icons (sized by font-size) or any component that takes a className.
export type NavIcon = ComponentType<{ className?: string }>;
