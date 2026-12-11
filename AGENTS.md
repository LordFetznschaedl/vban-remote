# AGENTS Guidelines for This Repository

VBAN-Remote is a Plugin for Elgato Stream Deck to interact using VBAN with VB-Audio Matrix.

## 1. Product Requirements

Interaction with VB-Audio Matrix using VBAN.

### 1.1 Device Status

Provide a Stream Deck Action that shows the current status of the selected device in VB-Audio Matrix.

### 1.2 Restart Audio Engine

Provide Stream Deck Actions that allow to restart the audio engine.

## 2. Documentation

Cross-cutting documentation should be written in .md Files in the documentation folder.
README.md file contains links to the documentations.

Consider the documentation written during the development process.

## 3. Project Structure

├── /com.lordfetznschaedl.vban-remote.sdPlugin  
│   └── contains all implementations and resources that are needed for the plugin  
│  
├── /documentation  
│   └── contains all documentation files that are created as described in 2. Documentation  
│  