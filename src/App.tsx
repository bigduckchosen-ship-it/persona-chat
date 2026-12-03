import { useEffect, useMemo, useState } from 'react';
import { fetchServerHealth } from './api/chatClient';
import { AgeGateScreen } from './components/AgeGateScreen';
import { CharacterPromptModal } from './components/CharacterPromptModal';
import { CharacterSelectScreen } from './components/CharacterSelectScreen';
import { ChatScreen } from './components/ChatScreen';
import { DEFAULT_CHARACTERS } from './data/characters';
import type {
  BoldnessLevel,
  CharacterCustomization,
  ChatMessage,
  ServerHealth,
} from './types/chat';
import {
  applyCustomization,
  loadAgeConfirmed,
  loadBoldness,
  loadChatHistories,
  loadCustomizations,
  saveAgeConfirmed,
  saveBoldness,
  saveCharacterHistory,
  saveCustomization,
} from './utils/storage';

export default function App() {
  const [ageConfirmed, setAgeConfirmed] = useState<boolean>(() => loadAgeConfirmed());
  const [boldness, setBoldness] = useState<BoldnessLevel>(() => loadBoldness());
  const [customizations, setCustomizations] = useState<
    Record<string, CharacterCustomization>
  >(() => loadCustomizations());
  const [histories, setHistories] = useState<Record<string, ChatMessage[]>>(() =>
    loadChatHistories()
  );
  const [activeCharacterId, setActiveCharacterId] = useState<string | null>(null);
  const [editingCharacterId, setEditingCharacterId] = useState<string | null>(null);
  const [health, setHealth] = useState<ServerHealth | null>(null);

  useEffect(() => {
    let active = true;
    void fetchServerHealth().then((result) => {
      if (active) setHealth(result);
    });
    return () => {
      active = false;
    };
  }, []);

  const resolvedCharacters = useMemo(
    () =>
      DEFAULT_CHARACTERS.map((char) =>
        applyCustomization(char, customizations)
      ),
    [customizations]
  );

  const activeCharacter = useMemo(
    () =>
      resolvedCharacters.find((c) => c.id === activeCharacterId) ?? null,
    [resolvedCharacters, activeCharacterId]
  );

  const editingCharacter = useMemo(
    () =>
      resolvedCharacters.find((c) => c.id === editingCharacterId) ?? null,
    [resolvedCharacters, editingCharacterId]
  );

  const handleConfirmAge = () => {
    saveAgeConfirmed(true);
    setAgeConfirmed(true);
  };

  const handleRevokeAge = () => {
    saveAgeConfirmed(false);
    setAgeConfirmed(false);
    setActiveCharacterId(null);
  };

  const handleChangeBoldness = (level: BoldnessLevel) => {
    setBoldness(level);
    saveBoldness(level);
  };

  const handleSaveCustomization = (
    characterId: string,
    customization: CharacterCustomization | null
  ) => {
    const updated = saveCustomization(characterId, customization);
    setCustomizations(updated);
  };

  const handleUpdateMessages = (characterId: string, nextMessages: ChatMessage[]) => {
    const updated = saveCharacterHistory(characterId, nextMessages);
    setHistories(updated);
  };

  if (!ageConfirmed) {
    return <AgeGateScreen onConfirm={handleConfirmAge} />;
  }

  return (
    <>
      {activeCharacter ? (
        <ChatScreen
          character={activeCharacter}
          messages={histories[activeCharacter.id] ?? []}
          boldness={boldness}
          nsfwAllowed={health?.nsfwAllowed ?? false}
          onChangeBoldness={handleChangeBoldness}
          onUpdateMessages={handleUpdateMessages}
          onBack={() => setActiveCharacterId(null)}
          onOpenPromptEditor={() => setEditingCharacterId(activeCharacter.id)}
        />
      ) : (
        <CharacterSelectScreen
          characters={resolvedCharacters}
          histories={histories}
          health={health}
          onSelectCharacter={(id) => setActiveCharacterId(id)}
          onEditPrompt={(char) => setEditingCharacterId(char.id)}
          onRevokeAgeGate={handleRevokeAge}
        />
      )}

      {editingCharacter && (
        <CharacterPromptModal
          character={editingCharacter}
          onClose={() => setEditingCharacterId(null)}
          onSave={handleSaveCustomization}
        />
      )}
    </>
  );
}
