# Realtime Voice Agent

A realtime conversational voice assistant built with Next.js, WebSockets, Mistral AI, realtime speech-to-text, streaming agent responses, text-to-speech, browser audio playback, voice activity detection, tool calling, and conversational memory.

The application allows a user to speak naturally with an AI assistant. Audio is streamed from the browser to a Node.js WebSocket server, transcribed in realtime, passed to a LangChain agent, converted back into speech, and streamed to the browser for playback.

The assistant also supports interruption, or barge-in, so the user can start speaking while the assistant is responding.

## Features

* Realtime microphone audio streaming
* Browser-based voice activity detection
* Realtime speech-to-text using Mistral
* Streaming AI agent responses
* Text-to-speech streaming
* Continuous audio chunk playback
* User interruption and barge-in support
* Cancellation using AbortController
* Conversation memory using LangGraph MemorySaver
* LangChain tool calling
* User profile lookup
* Current date lookup
* Consultation booking tool
* WebSocket-based realtime communication
* Voice-friendly AI responses
* Multi-turn conversations

## Tech Stack

### Frontend

* Next.js
* React
* TypeScript
* Web Audio API
* AudioWorklet
* WebSocket API
* `@ricky0123/vad-web`

### Backend

* Node.js
* TypeScript
* `ws`
* Mistral AI SDK
* LangChain
* LangGraph
* Zod

## Architecture

The application follows a streaming pipeline:

```text
Microphone
    |
    v
AudioWorklet
    |
    v
WebSocket
    |
    v
Mistral Realtime STT
    |
    v
LangChain Agent
    |
    v
Mistral TTS
    |
    v
WebSocket
    |
    v
Browser Audio Player
```

The full realtime flow looks like this:

```text
User speaks
    |
    v
Voice Activity Detection
    |
    +--> speech.start
    |
    v
PCM audio chunks
    |
    v
WebSocket server
    |
    v
Realtime transcription
    |
    +--> stt.delta
    |
    +--> stt.done
            |
            v
       LangChain Agent
            |
            +--> agent.delta
            |
            +--> agent.done
                    |
                    v
                Mistral TTS
                    |
                    +--> tts.delta
                    |
                    +--> tts.done
                            |
                            v
                    Browser Audio Player
```

## Barge-In and Interruption

The assistant supports interruption while it is generating or speaking.

When the user starts speaking:

```text
speech.start
    |
    +--> stop browser audio playback
    |
    +--> abort active agent generation
    |
    +--> abort active TTS generation
    |
    +--> start a new STT turn
```

This prevents the previous assistant response from continuing after the user interrupts.

The client also receives:

```json
{
  "type": "all.cancel"
}
```

This clears any audio already queued in the browser.

## Realtime Events

The application communicates between the browser and WebSocket server using binary audio data and JSON control events.

### Browser to Server

#### Start of speech

```json
{
  "type": "speech.start"
}
```

#### End of speech

```json
{
  "type": "speech.stop"
}
```

#### Stop active voice session

```json
{
  "type": "session.idle"
}
```

Microphone audio is sent separately as binary WebSocket messages.

### Server to Browser

#### Partial transcription

```json
{
  "type": "stt.delta",
  "transcript": "Hello"
}
```

#### Final transcription

```json
{
  "type": "stt.done",
  "transcript": "Hello, how are you?"
}
```

#### Agent streaming response

```json
{
  "type": "agent.delta",
  "message": "Hello"
}
```

#### Completed agent response

```json
{
  "type": "agent.done",
  "message": "Hello, how can I help you?"
}
```

#### TTS audio chunk

```json
{
  "type": "tts.delta",
  "speech": "BASE64_AUDIO_DATA"
}
```

#### TTS generation complete

```json
{
  "type": "tts.done"
}
```

#### Cancel active response

```json
{
  "type": "all.cancel"
}
```

## Audio Pipeline

The browser captures microphone audio using the Web Audio API.

The recording pipeline is:

```text
getUserMedia
    |
    v
MediaStreamAudioSourceNode
    |
    v
AudioWorklet
    |
    v
PCM audio chunks
    |
    v
WebSocket
```

The application currently uses:

```text
Sample rate: 48,000 Hz
Channels: Mono
Input encoding: PCM signed sixteen-bit little-endian
```

The AudioWorklet converts browser Float32 audio samples into PCM sixteen-bit audio before sending them to the backend.

## Voice Activity Detection

Voice activity detection is handled in the browser using Silero VAD through:

```text
@ricky0123/vad-web
```

The VAD detects:

```text
speech.start
speech.stop
```

These events are used to control realtime transcription sessions and interruption behavior.

Example configuration:

```ts
const vad = await MicVAD.new({
  model: "v5",

  positiveSpeechThreshold: 0.5,
  negativeSpeechThreshold: 0.35,

  redemptionMs: 800,
  minSpeechMs: 250,

  onSpeechStart: () => {
    // Handle speech start
  },

  onSpeechEnd: () => {
    // Handle speech end
  },
});
```

Duplicate speech events should be guarded on both the frontend and backend.

## Speech-to-Text

Realtime transcription is handled using Mistral realtime transcription.

Model:

```text
voxtral-mini-transcribe-realtime-2602
```

Audio configuration:

```ts
{
  encoding: AudioEncoding.PcmS16le,
  sampleRate: 48000,
}
```

Each user turn creates an audio stream that is consumed by the realtime transcription API.

The STT layer emits:

```text
stt.delta
stt.done
```

The persistent STT event stream allows the rest of the application pipeline to remain active across multiple user turns.

## AI Agent

The conversational agent is built using LangChain.

Example model configuration:

```ts
const agent = new MistralAgent({
  model: "mistral-small-latest",
});
```

The agent receives final STT transcripts and streams response tokens.

The agent emits:

```text
agent.delta
agent.done
```

The streaming mode allows the client to receive response text as it is generated.

## Conversation Memory

Conversation memory is handled using LangGraph:

```ts
const checkpointer = new MemorySaver();
```

Each conversation should use a string-based thread identifier:

```ts
configurable: {
  thread_id: "conversation-id",
}
```

For multi-user applications, generate a unique thread ID for each user or WebSocket session.

Example:

```ts
const threadId = crypto.randomUUID();
```

## Tools

The agent can call application tools.

Example tools include:

### Get Current Date

Returns the current date so the agent can resolve requests such as:

```text
Book a consultation tomorrow.
```

### Get User Profile

Returns user profile information.

Example:

```json
{
  "name": "John Doe",
  "age": 23
}
```

### Book Consultation

Books a consultation for a specific date.

Tool schemas should use JSON-compatible values.

For dates, use strings instead of:

```ts
z.date()
```

Use:

```ts
z.iso.date()
```

Example:

```ts
schema: z.object({
  bookingDate: z.iso.date(),
})
```

The tool can then convert the value into a JavaScript Date internally.

## Text-to-Speech

Speech generation uses Mistral TTS.

Model:

```text
voxtral-mini-tts-2603
```

The server requests streaming PCM audio.

The TTS layer emits:

```text
tts.delta
tts.done
```

Each audio chunk is forwarded to the browser immediately.

The browser schedules received audio chunks sequentially using the Web Audio API.

## Audio Playback

The browser audio player:

* receives Base64 PCM audio chunks,
* converts them into Float32 samples,
* creates AudioBuffer objects,
* schedules chunks sequentially,
* supports immediate interruption,
* tracks when actual playback finishes.

It is important to distinguish between:

```text
TTS generation complete
```

and:

```text
Browser playback complete
```

The `tts.done` event only means the server has finished generating audio.

The browser may still have queued audio waiting to play.

The UI should return to the listening state only after all queued audio sources have finished playback.

## Streaming Pipeline

The backend uses async generators to build the pipeline.

```ts
const sttGenerator = tapGenerator(
  stt.startGenerator(),
  (event) => {
    ws.send(JSON.stringify(event));
  },
);

const agentGenerator = tapGenerator(
  agent.startGenerator(sttGenerator),
  (event) => {
    ws.send(JSON.stringify(event));
  },
);

const ttsGenerator = tts.startGenerator(
  agentGenerator,
);

for await (const event of ttsGenerator) {
  ws.send(JSON.stringify(event));
}
```

The final `for await` loop drives the complete generator pipeline.

A generator is lazy and will not run until it is consumed.

## Tap Generator

The project uses a reusable generator utility to observe events without interrupting the stream.

```ts
export async function* tapGenerator<T>(
  stream: AsyncIterable<T>,
  callback: (event: T) => void,
): AsyncIterable<T> {
  for await (const event of stream) {
    callback(event);

    yield event;
  }
}
```

This allows events to be sent to the frontend while still forwarding them to the next processing stage.

## Cancellation

The agent and TTS implementations use AbortController.

When the user interrupts:

```ts
agent.stop();
tts.stop();
```

Each service keeps an AbortController for its currently active generation.

Example:

```ts
stop(): void {
  this.abortController?.abort();
  this.abortController = null;
}
```

Aborted operations should be handled as expected interruptions rather than fatal errors.

## Voice-Friendly System Prompt

The assistant is instructed to generate responses optimized for text-to-speech.

Recommended rules include:

* Respond in the same language as the user.
* Use natural spoken language.
* Keep responses concise.
* Avoid markdown.
* Avoid emojis.
* Avoid complex formatting.
* Convert symbols and numbers into spoken forms when appropriate.
* Expand abbreviations when needed.
* Use short sentences.
* Keep responses under three hundred words when possible.
* Immediately focus on the newest request when interrupted.

This improves speech synthesis quality and reduces voice response latency.

## Installation

Clone the project:

```bash
git clone <your-repository-url>
cd realtime-voice-agent
```

Install dependencies:

```bash
npm install
```

## Environment Variables

Create a `.env` file in the project root:

```env
MISTRAL_API_KEY=your_mistral_api_key
```

Do not commit your `.env` file.

## Start the Next.js Application

```bash
npm run dev
```

The frontend should run at:

```text
http://localhost:3000
```

## Start the WebSocket Server

The project uses a separate Node.js WebSocket server.

```bash
npm run start-socket
```

Example script:

```json
{
  "scripts": {
    "start-socket": "node --env-file=\"$PWD/.env\" --import tsx server.ts"
  }
}
```

The WebSocket server runs at:

```text
ws://localhost:8000
```

## Suggested Project Structure

```text
realtime-voice-agent
|
├── app
|
├── components
|
├── hooks
│   ├── use-audio-player.ts
│   ├── use-audio-recorder.ts
│   ├── use-voice-agent.ts
│   └── use-web-socket.ts
|
├── lib
│   ├── mistral
│   │   ├── agent.ts
│   │   ├── stt.ts
│   │   └── tts.ts
│   |
│   ├── tools
│   │   └── index.ts
│   |
│   └── utils.ts
|
├── public
│   └── recorder-worklet.js
|
├── server.ts
├── package.json
└── .env
```

## Voice Agent States

The UI uses the following high-level states:

```text
idle
listening
thinking
speaking
asleep
```

Typical transitions:

```text
idle
  |
  v
listening
  |
  v
thinking
  |
  v
speaking
  |
  v
listening
```

When interrupted:

```text
speaking
  |
  v
speech.start
  |
  v
listening
```

When the session becomes idle:

```text
any active state
  |
  v
stop microphone
stop playback
abort agent
abort TTS
  |
  v
idle
```

The WebSocket connection can remain open while the voice session is idle.

## Important Realtime Considerations

### Do not store streamed audio chunks in React state

High-frequency WebSocket messages such as:

```text
tts.delta
```

should be handled directly through event subscriptions.

Using React state as a transport mechanism may cause intermediate streaming events to be replaced before they are processed.

React state should be used for UI state, while realtime audio events should be processed immediately.

### Guard Duplicate VAD Events

Voice activity detection may emit duplicate or rapidly repeated events.

Both frontend and backend should guard against:

```text
speech.start
speech.start
speech.start
```

and:

```text
speech.stop
speech.stop
```

### Keep WebSocket Messages and Audio Separate

Use:

```text
Binary WebSocket messages
```

for microphone audio.

Use:

```text
JSON WebSocket messages
```

for control and AI events.

### Async Generators Must Be Consumed

Creating an async generator does not start it.

This:

```ts
const generator = someGenerator();
```

does not execute the stream.

It must eventually be consumed:

```ts
for await (const event of generator) {
  // process event
}
```

## Future Improvements

Possible improvements include:

* Persistent realtime TTS sessions
* Lower-latency text-to-speech streaming
* Server-side turn IDs
* Better echo cancellation
* Assistant audio suppression from VAD
* Persistent conversation storage
* Database-backed user profiles
* Real calendar booking integration
* Authentication
* Multiple concurrent users
* Production WebSocket deployment
* Reconnection handling
* Session recovery
* Better observability and tracing

## License

Add your preferred license here.

For example:

```text
MIT License
```

## Author

Muhammad Faizan

Built as a realtime voice agent experiment using Mistral AI, LangChain, LangGraph, WebSockets, and browser audio APIs.
