#pragma once
#include "CoreMinimal.h"

#include "Subsystems/GameInstanceSubsystem.h"
#include "Engine/LevelStreaming.h"
#include "Containers/Ticker.h"
#include "Engine/DataAsset.h"
#include "Data/XiuXianPlayerSaveData.h"
#include "World/XiuXianSceneCatalog.h"
#include "XiuXianGameManagerSubsystem.generated.h"
// Source/XiuXian/Core/XiuXianGameManagerSubsystem.h  (GameInstanceSubsystem = persistent across levels)
UCLASS()
class XIUXIAN_API UXiuXianGameManagerSubsystem : public UGameInstanceSubsystem
{
    GENERATED_BODY()
public:
    UPROPERTY(BlueprintReadOnly) FPlayerSaveData PlayerData;       // Appendix F §F.1
    UPROPERTY(BlueprintReadOnly) int32 Gold = 0;                    // mirror of PlayerData.Gold (write through AddGold)
    UPROPERTY(BlueprintReadOnly) int32 QualityLevel = 2;            // 2 High, 1 Medium, 0 Low
    UPROPERTY() TMap<FName, FSceneCatalogEntry> SceneCatalog;       // copied from DA_SceneCatalog in Initialize() (Appendix F §F.3)

    UFUNCTION(BlueprintCallable) void ChangeScene(FName SceneId);   // full protocol: Appendix F §F.4
    UFUNCTION(BlueprintCallable) void AddExp(int32 Amount);
    UFUNCTION(BlueprintCallable) void AddGold(int32 Amount);

private:
    UPROPERTY() TObjectPtr<ULevelStreaming> CurrentSubLevel;   // the streamed scene sublevel currently shown
    UPROPERTY() FName CurrentSceneId = NAME_None;
    UPROPERTY() FName PendingSceneId = NAME_None;
    UPROPERTY() TObjectPtr<ULevelStreaming> PendingSubLevel;
    UPROPERTY() TObjectPtr<UXiuXianSceneCatalog> SceneCatalogAsset;
    bool bIsTransitioning = false;
    FTSTicker::FDelegateHandle FadeTickerHandle;   // real-time delay helper (not dilated)
    FTSTicker::FDelegateHandle TimeoutTickerHandle;

    UFUNCTION() void HandleSceneShown();
    void FinishTransition(bool bSuccess);
};
