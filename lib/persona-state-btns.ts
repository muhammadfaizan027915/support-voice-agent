import type { PersonaState } from "@/components/ai-elements/persona";
import type { LucideIcon } from "lucide-react";
import {
  BrainIcon,
  CircleIcon,
  EyeClosedIcon,
  MegaphoneIcon,
  MicIcon,
} from "lucide-react";

export type PersonaStateButtonType = {
  state: PersonaState;
  icon: LucideIcon;
  label: string;
  action?: "handleIdle" | "handleListening" | "handleAsleep" ;
};  

export const personaStateButtons: PersonaStateButtonType[] = [
  {
    icon: CircleIcon,
    label: "Idle",
    state: "idle",
    action: "handleIdle"
  },
  {
    icon: MicIcon,
    label: "Listening",
    state: "listening",
    action: "handleListening" 
  },
  {
    icon: BrainIcon,
    label: "Thinking",
    state: "thinking", 
  },
  {
    icon: MegaphoneIcon,
    label: "Speaking",
    state: "speaking"
  },
  {
    icon: EyeClosedIcon,
    label: "Asleep",
    state: "asleep",
    action: "handleAsleep"
  },
];


export const disabledPersonaButtonsOnAsleep = ["Listening", "Thinking", "Speaking"]