#include "XiuXianSaveManagerSubsystem.h"
#include "XiuXianGameManagerSubsystem.h"
#include "Core/XiuXianProjectSettings.h"
#include "GameplayMessageSubsystem.h"
#include "Kismet/GameplayStatics.h"

// Source/XiuXian/Core/XiuXianSaveManagerSubsystem.cpp
void UXiuXianSaveManagerSubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
    Super::Initialize(Collection);
    if (UGameInstance* GI = GetGameInstance())
    {
        if (UGameplayMessageSubsystem* Bus = UGameplayMessageSubsystem::Get(GI))
        {
            LevelUpHandle  = Bus->RegisterListener<UXiuXianSaveManagerSubsystem, FPlayerLevelUpMessage>(
                TAG_Event_Player_LevelUp, this, &UXiuXianSaveManagerSubsystem::OnPlayerLevelUp);
            RealmHandle    = Bus->RegisterListener<UXiuXianSaveManagerSubsystem, FRealmBrokenMessage>(
                TAG_Event_Realm_Broken, this, &UXiuXianSaveManagerSubsystem::OnRealmBroken);
        }
    }
}

void UXiuXianSaveManagerSubsystem::Deinitialize()
{
    LevelUpHandle.Unregister();
    RealmHandle.Unregister();
    Super::Deinitialize();
}

// Source/XiuXian/Core/XiuXianSaveManagerSubsystem.cpp
bool UXiuXianSaveManagerSubsystem::SaveGameToSlot(const FString& SlotName)
{
    UXiuXianSaveGame* Save = Cast<UXiuXianSaveGame>(
        UGameplayStatics::CreateSaveGameObject(UXiuXianSaveGame::StaticClass()));
    if (!Save) { return false; }

    Save->Player = GetGameInstance()->GetSubsystem<UXiuXianGameManagerSubsystem>()->PlayerData;
    // ... copy karma snapshot, world flags ...
    return UGameplayStatics::SaveGameToSlot(Save, SlotName, 0);
}

bool UXiuXianSaveManagerSubsystem::LoadGameFromSlot(const FString& SlotName)
{
    USaveGame* Loaded = UGameplayStatics::LoadGameFromSlot(SlotName, 0);
    UXiuXianSaveGame* Save = Cast<UXiuXianSaveGame>(Loaded);
    if (!Save) { return false; }

    GetGameInstance()->GetSubsystem<UXiuXianGameManagerSubsystem>()->PlayerData = Save->Player;
    return true;
}

// Level-up and realm breakthrough are auto-save triggers (Appendix F, auto-save rules).
void UXiuXianSaveManagerSubsystem::OnPlayerLevelUp(FGameplayTag Channel, const FPlayerLevelUpMessage& Payload)
{
    const UXiuXianProjectSettings* Settings = GetDefault<UXiuXianProjectSettings>();
    if (Settings->bAllowAutoSave) { SaveGameToSlot(Settings->AutoSaveSlot); }
}

void UXiuXianSaveManagerSubsystem::OnRealmBroken(FGameplayTag Channel, const FRealmBrokenMessage& Payload)
{
    const UXiuXianProjectSettings* Settings = GetDefault<UXiuXianProjectSettings>();
    if (Settings->bAllowAutoSave) { SaveGameToSlot(Settings->AutoSaveSlot); }
}
