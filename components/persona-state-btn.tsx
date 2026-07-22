"use client";

import type { PersonaState } from "@/components/ai-elements/persona";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { PersonaStateButtonType } from "@/lib/persona-state-btns";
import { memo, useCallback } from "react";

type PersonaStateButtonProps = {
  currentState: PersonaState;
  state: PersonaStateButtonType;
  onStateChange?: (state: PersonaState) => void;
  disabled?: boolean;
};

export const PersonaStateButton = memo(
  ({
    state,
    currentState,
    onStateChange,
    disabled,
  }: PersonaStateButtonProps) => {
    const handleClick = useCallback(
      () => onStateChange?.(state.state),
      [onStateChange, state.state],
    );

    return (
      <Tooltip key={state.state}>
        <TooltipTrigger
          render={
            <Button
              disabled={disabled}
              onClick={handleClick}
              size="icon-sm"
              variant={currentState === state.state ? "default" : "outline"}
            >
              <state.icon className="size-4" />
            </Button>
          }
        />
        <TooltipContent>{state.label}</TooltipContent>
      </Tooltip>
    );
  },
);
