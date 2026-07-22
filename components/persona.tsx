"use client";

import { Persona as BasePersona } from "@/components/ai-elements/persona";
import { disabledPersonaButtonsOnAsleep, personaStateButtons } from "@/lib/persona-state-btns";
import { ButtonGroup } from "@/components/ui/button-group";
import { PersonaStateButton } from "@/components/persona-state-btn";
import { useVoiceAgent } from "@/hooks/use-voice-agent";


export function Persona() {
  const { state, ...actions } = useVoiceAgent();

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4">
      <BasePersona className="size-32" state={state} variant="obsidian" />

      <ButtonGroup orientation="horizontal">
        {personaStateButtons.map((personaStateButton) => (
          <PersonaStateButton
            currentState={state}
            key={personaStateButton.state}
            state={personaStateButton}
            disabled={state === "asleep" && disabledPersonaButtonsOnAsleep.includes(personaStateButton.label)}
            {...(personaStateButton.action && {
              onStateChange: actions[personaStateButton.action],
            })}
          />
        ))}
      </ButtonGroup>
    </div>
  );
}
