import streamDeck from "@elgato/streamdeck";

import { MatrixClient } from "../vban/matrix-client";

/**
 * Shared connection to VB-Audio Matrix, used by all actions.
 */
export const matrix = new MatrixClient(streamDeck.logger.createScope("VBAN"));
