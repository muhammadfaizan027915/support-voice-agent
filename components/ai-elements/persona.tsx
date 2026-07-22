"use client";

import { cn } from "@/lib/utils";
import type { RiveParameters } from "@rive-app/react-webgl2";
import {
  useRive,
  useStateMachineInput,
  useViewModel,
  useViewModelInstance,
  useViewModelInstanceColor,
} from "@rive-app/react-webgl2";
import type { FC, ReactNode } from "react";
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/**
 * Prevent React Strict Mode's temporary first mount from
 * creating an unnecessary WebGL context.
 *
 * The official AI Elements Persona uses this approach.
 */
const useStrictModeSafeInit = () => {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setReady(true);
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);

  return ready;
};

export type PersonaState =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "asleep";

interface PersonaProps {
  state: PersonaState;

  onLoad?: RiveParameters["onLoad"];
  onLoadError?: RiveParameters["onLoadError"];
  onReady?: () => void;
  onPause?: RiveParameters["onPause"];
  onPlay?: RiveParameters["onPlay"];
  onStop?: RiveParameters["onStop"];

  className?: string;
  variant?: keyof typeof sources;
}

const stateMachine = "default";

const sources = {
  command: {
    dynamicColor: true,
    hasModel: true,
    source:
      "https://ejiidnob33g9ap1r.public.blob.vercel-storage.com/command-2.0.riv",
  },

  glint: {
    dynamicColor: true,
    hasModel: true,
    source:
      "https://ejiidnob33g9ap1r.public.blob.vercel-storage.com/glint-2.0.riv",
  },

  halo: {
    dynamicColor: true,
    hasModel: true,
    source:
      "https://ejiidnob33g9ap1r.public.blob.vercel-storage.com/halo-2.0.riv",
  },

  mana: {
    dynamicColor: false,
    hasModel: true,
    source:
      "https://ejiidnob33g9ap1r.public.blob.vercel-storage.com/mana-2.0.riv",
  },

  obsidian: {
    dynamicColor: true,
    hasModel: true,
    source:
      "https://ejiidnob33g9ap1r.public.blob.vercel-storage.com/obsidian-2.0.riv",
  },

  opal: {
    dynamicColor: false,
    hasModel: false,
    source:
      "https://ejiidnob33g9ap1r.public.blob.vercel-storage.com/orb-1.2.riv",
  },
} as const;

/* -------------------------------------------------------------------------- */
/* Theme                                                                      */
/* -------------------------------------------------------------------------- */

const getCurrentTheme = (): "light" | "dark" => {
  if (typeof window === "undefined") {
    return "light";
  }

  if (document.documentElement.classList.contains("dark")) {
    return "dark";
  }

  if (
    window.matchMedia?.("(prefers-color-scheme: dark)")
      .matches
  ) {
    return "dark";
  }

  return "light";
};

const useTheme = (enabled: boolean) => {
  const [theme, setTheme] = useState<"light" | "dark">(
    "light"
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const updateTheme = () => {
      setTheme(getCurrentTheme());
    };

    // Set correct theme immediately after mounting.
    updateTheme();

    // Listen for next-themes / class changes.
    const observer = new MutationObserver(updateTheme);

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    // Listen for operating-system theme changes.
    const mediaQuery = window.matchMedia(
      "(prefers-color-scheme: dark)"
    );

    mediaQuery.addEventListener("change", updateTheme);

    return () => {
      observer.disconnect();

      mediaQuery.removeEventListener(
        "change",
        updateTheme
      );
    };
  }, [enabled]);

  return theme;
};

/* -------------------------------------------------------------------------- */
/* Persona with Rive ViewModel                                                */
/* -------------------------------------------------------------------------- */

interface PersonaWithModelProps {
  rive: ReturnType<typeof useRive>["rive"];
  source: (typeof sources)[keyof typeof sources];
  children: ReactNode;
}

const PersonaWithModel = memo(
  ({
    rive,
    source,
    children,
  }: PersonaWithModelProps) => {
    const theme = useTheme(source.dynamicColor);

    const viewModel = useViewModel(rive, {
      useDefault: true,
    });

    const viewModelInstance = useViewModelInstance(
      viewModel,
      {
        rive,
        useDefault: true,
      }
    );

    const color = useViewModelInstanceColor(
      "color",
      viewModelInstance
    );

    useEffect(() => {
      if (!source.dynamicColor || !color) {
        return;
      }

      if (theme === "dark") {
        color.setRgb(255, 255, 255);
      } else {
        color.setRgb(0, 0, 0);
      }
    }, [color, source.dynamicColor, theme]);

    return children;
  }
);

PersonaWithModel.displayName = "PersonaWithModel";

/* -------------------------------------------------------------------------- */
/* Persona without ViewModel                                                  */
/* -------------------------------------------------------------------------- */

interface PersonaWithoutModelProps {
  children: ReactNode;
}

const PersonaWithoutModel = memo(
  ({ children }: PersonaWithoutModelProps) =>
    children
);

PersonaWithoutModel.displayName =
  "PersonaWithoutModel";

/* -------------------------------------------------------------------------- */
/* Persona                                                                    */
/* -------------------------------------------------------------------------- */

export const Persona: FC<PersonaProps> = memo(
  ({
    variant = "obsidian",
    state = "idle",

    onLoad,
    onLoadError,
    onReady,
    onPause,
    onPlay,
    onStop,

    className,
  }) => {
    const source = sources[variant];

    /*
     * The actual Rive canvas is hidden while loading.
     *
     * Once Rive loads, we wait two browser frames before
     * revealing it. This prevents the canvas from suddenly
     * appearing on its first painted frame.
     */
    const [visible, setVisible] = useState(false);

    const revealFrameOneRef = useRef<number | null>(
      null
    );

    const revealFrameTwoRef = useRef<number | null>(
      null
    );

    /*
     * Keep callback references fresh without changing the
     * useRive configuration every parent render.
     */
    const callbacksRef = useRef({
      onLoad,
      onLoadError,
      onReady,
      onPause,
      onPlay,
      onStop,
    });

    useEffect(() => {
      callbacksRef.current = {
        onLoad,
        onLoadError,
        onReady,
        onPause,
        onPlay,
        onStop,
      };
    }, [
      onLoad,
      onLoadError,
      onReady,
      onPause,
      onPlay,
      onStop,
    ]);

    /*
     * Reset the entrance animation when the visual variant
     * itself changes.
     */
    useEffect(() => {
      setVisible(false);
    }, [variant]);

    /*
     * Clean up pending animation frames.
     */
    useEffect(() => {
      return () => {
        if (revealFrameOneRef.current !== null) {
          cancelAnimationFrame(
            revealFrameOneRef.current
          );
        }

        if (revealFrameTwoRef.current !== null) {
          cancelAnimationFrame(
            revealFrameTwoRef.current
          );
        }
      };
    }, []);

    const stableCallbacks = useMemo(
      () => ({
        onLoad: ((event) => {
          /*
           * Call the consumer callback first.
           */
          callbacksRef.current.onLoad?.(event);

          /*
           * Do not reveal immediately when onLoad fires.
           *
           * Frame 1:
           * Rive/browser gets a chance to paint the canvas.
           *
           * Frame 2:
           * React changes opacity/scale and CSS performs the
           * smooth entrance transition.
           */
          revealFrameOneRef.current =
            requestAnimationFrame(() => {
              revealFrameTwoRef.current =
                requestAnimationFrame(() => {
                  setVisible(true);
                });
            });
        }) as RiveParameters["onLoad"],

        onLoadError: ((event) => {
          callbacksRef.current.onLoadError?.(event);
        }) as RiveParameters["onLoadError"],

        onPause: ((event) => {
          callbacksRef.current.onPause?.(event);
        }) as RiveParameters["onPause"],

        onPlay: ((event) => {
          callbacksRef.current.onPlay?.(event);
        }) as RiveParameters["onPlay"],

        onStop: ((event) => {
          callbacksRef.current.onStop?.(event);
        }) as RiveParameters["onStop"],

        onReady: () => {
          callbacksRef.current.onReady?.();
        },
      }),
      []
    );

    /*
     * Keep the official Strict Mode safety behavior.
     */
    const ready = useStrictModeSafeInit();

    const { rive, RiveComponent } = useRive(
      ready
        ? {
            src: source.source,

            stateMachines: stateMachine,

            autoplay: true,

            /*
             * Shared renderer helps avoid unnecessary
             * WebGL contexts.
             */
            useOffscreenRenderer: true,

            onLoad: stableCallbacks.onLoad,

            onLoadError:
              stableCallbacks.onLoadError,

            onPause: stableCallbacks.onPause,

            onPlay: stableCallbacks.onPlay,

            onStop: stableCallbacks.onStop,

            onRiveReady:
              stableCallbacks.onReady,
          }
        : null
    );

    /* ---------------------------------------------------------------------- */
    /* State machine inputs                                                   */
    /* ---------------------------------------------------------------------- */

    const listeningInput = useStateMachineInput(
      rive,
      stateMachine,
      "listening"
    );

    const thinkingInput = useStateMachineInput(
      rive,
      stateMachine,
      "thinking"
    );

    const speakingInput = useStateMachineInput(
      rive,
      stateMachine,
      "speaking"
    );

    const asleepInput = useStateMachineInput(
      rive,
      stateMachine,
      "asleep"
    );

    useEffect(() => {
      if (listeningInput) {
        listeningInput.value =
          state === "listening";
      }

      if (thinkingInput) {
        thinkingInput.value =
          state === "thinking";
      }

      if (speakingInput) {
        speakingInput.value =
          state === "speaking";
      }

      if (asleepInput) {
        asleepInput.value =
          state === "asleep";
      }
    }, [
      state,
      listeningInput,
      thinkingInput,
      speakingInput,
      asleepInput,
    ]);

    /* ---------------------------------------------------------------------- */
    /* Rive canvas                                                            */
    /* ---------------------------------------------------------------------- */

    const riveElement = (
      <RiveComponent
        className={cn(
          /*
           * Default Persona sizing.
           */
          "size-16 shrink-0",

          /*
           * Smooth initial entrance.
           *
           * The Rive canvas exists while loading but remains
           * invisible. It then gently fades/scales into view.
           */
          "transition-[opacity,transform,filter]",
          "duration-700",
          "ease-out",
          "will-change-[opacity,transform,filter]",

          visible
            ? [
                "opacity-100",
                "scale-100",
                "blur-0",
              ]
            : [
                "pointer-events-none",
                "opacity-0",
                "scale-[0.92]",
                "blur-[2px]",
              ],

          className
        )}
      />
    );

    if (source.hasModel) {
      return (
        <PersonaWithModel
          rive={rive}
          source={source}
        >
          {riveElement}
        </PersonaWithModel>
      );
    }

    return (
      <PersonaWithoutModel>
        {riveElement}
      </PersonaWithoutModel>
    );
  }
);

Persona.displayName = "Persona";