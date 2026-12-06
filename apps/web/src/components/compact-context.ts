import { createContext } from 'react';

/**
 * Whether option groups are laid out for a slim panel: swatches in two
 * columns, text choices in one narrow list. The docked tool panels set it;
 * the wider popover panels keep the roomy layout.
 */
export const CompactContext = createContext(false);
