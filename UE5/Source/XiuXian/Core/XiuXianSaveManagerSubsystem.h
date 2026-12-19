#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "GameplayTagContainer.h"
#include "GameplayMessageSubsystem.h"
#include "Kismet/GameplayStatics.h"
#include "XiuXianMessages.h"
#include "XiuXianSaveGame.h"
#include "XiuXianSaveManagerSubsystem.generated.h"

UCLASS()
class XIUXIAN_API UXiuXianSaveManagerSubsystem : public UGameInstanceSubsystem
{
    GENERATED_BODY()
public:
    virtual void Initialize(FSubsystemCollectionBase& Collection) override;
    virtual void Deinitialize() override;
    UFUNCTION(BlueprintCallable) bool SaveGameToSlot(const FString& SlotName);
    UFUNCTION(BlueprintCallable) bool LoadGameFromSlot(const FString& SlotName);
    // Internally: UXiuXianSaveGame* Save = Cast<UXiuXianSaveGame>(UGameplayStatics::CreateSaveGameObject(...));
    // UGameplayStatics::SaveGameToSlot(Save, SlotName, 0);  -> Saved/SaveGames/<SlotName>.sav
private:
    FGameplayMessageListenerHandle LevelUpHandle;
    FGameplayMessageListenerHandle RealmHandle;

    void OnPlayerLevelUp(FGameplayTag Channel, const FPlayerLevelUpMessage& Payload);
    void OnRealmBroken(FGameplayTag Channel, const FRealmBrokenMessage& Payload);
};
