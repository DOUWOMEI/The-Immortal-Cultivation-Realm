#pragma once
#include "CoreMinimal.h"

#include "Engine/DataAsset.h"
#include "Engine/World.h"
#include "XiuXianSceneCatalog.generated.h"
// Source/XiuXian/World/XiuXianSceneCatalog.h
USTRUCT(BlueprintType)
struct XIUXIAN_API FSceneCatalogEntry
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadOnly) FName SceneId;                 // catalog key, e.g. "SectGate"
    UPROPERTY(EditAnywhere, BlueprintReadOnly) FName SubLevelName;            // "L_SectGate" (package short name for GetStreamingLevel)
    UPROPERTY(EditAnywhere, BlueprintReadOnly) TSoftObjectPtr<UWorld> SubLevel; // /Game/XiuXian/Maps/Scenes/Sect/L_SectGate
    UPROPERTY(EditAnywhere, BlueprintReadOnly) FName RegionId;                // DT_WorldRegions row
    UPROPERTY(EditAnywhere, BlueprintReadOnly) FName EntryPortalId;           // PlayerStartTag of the destination spawn
    UPROPERTY(EditAnywhere, BlueprintReadOnly) FName BgmId;                   // MS_BGM_* / MetaSound id
    UPROPERTY(EditAnywhere, BlueprintReadOnly) bool bUnloadOnExit = true;
    UPROPERTY(EditAnywhere, BlueprintReadOnly) float FadeOutSeconds = 0.3f;
    UPROPERTY(EditAnywhere, BlueprintReadOnly) float FadeInSeconds = 0.3f;
};

UCLASS(BlueprintType)
class XIUXIAN_API UXiuXianSceneCatalog : public UPrimaryDataAsset
{
    GENERATED_BODY()
public:
    UPROPERTY(EditAnywhere, BlueprintReadOnly) TMap<FName, FSceneCatalogEntry> Entries;
};
