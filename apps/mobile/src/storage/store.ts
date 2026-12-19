/**
 * Where a piece of state is kept between app launches. Screens never touch
 * storage directly, so the AsyncStorage version can later be swapped for one
 * that talks to the API without changing anything else.
 */
export interface Store<State> {
  /** The saved state, or null if there isn't any (or it couldn't be read). */
  load(): Promise<State | null>;
  save(state: State): Promise<void>;
}
