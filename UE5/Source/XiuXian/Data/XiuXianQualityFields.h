#pragma once
#include "CoreMinimal.h"
#include "XiuXianQualityFields.generated.h"

// Source/XiuXian/Data/XiuXianQualityFields.h — inherited by item / material / product structs
USTRUCT(BlueprintType)
struct XIUXIAN_API FXiuXianQualityFields
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadOnly) int32 QualityRank = 0;   // 0-7, determines color and multiplier
    UPROPERTY(EditAnywhere, BlueprintReadOnly) FName Affinity;          // element affinity
    UPROPERTY(EditAnywhere, BlueprintReadOnly) TMap<FName, float> BaseStats;
};

// Helpers in UXiuXianQualityLibrary:
FLinearColor DisplayColor(const UObject* WorldContext, const FXiuXianQualityFields& Item)
{
    return UXiuXianQualityLibrary::GetGrade(WorldContext, Item.QualityRank).Color;
}

TMap<FName, float> FinalStats(const UObject* WorldContext, const FXiuXianQualityFields& Item)
{
    const float M = UXiuXianQualityLibrary::GetGrade(WorldContext, Item.QualityRank).PowerMultiplier;
    TMap<FName, float> Out;
    for (const TPair<FName, float>& Pair : Item.BaseStats)
    {
        Out.Add(Pair.Key, Pair.Value * M);   // each BaseStats entry x M
    }
    return Out;
}
