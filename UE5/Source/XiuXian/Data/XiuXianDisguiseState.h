#pragma once
#include "CoreMinimal.h"
#include "XiuXianDisguiseState.generated.h"

// Source/XiuXian/Data/XiuXianDisguiseState.h
USTRUCT(BlueprintType)
struct XIUXIAN_API FDisguiseState
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FText IdentityName;       // Chinese (String Table, iron rule)
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Grade = 0;          // 0 Mortal 1 Spirit 2 Treasure 3 King 4 Emperor 5 Saint 6 Immortal 7 Divine
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 HidesMinor = 0;     // minor stages that can be hidden downward
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 FakesMinor = 0;     // minor stages that can be forged upward
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 DeceptionLimit = 0; // deception limit (in minor stages)
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Skills;     // Face-changing/aura-concealing/spirit-swapping/phantom body
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float ManaDrainPerMin = 0.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) bool bExposed = false;

    bool CanPass(int32 ObserverIndex, int32 RealIndex, bool bHasMirror, int32 MirrorTier) const
    {
        if (bExposed) { return false; }
        // Demon-Revealing Mirror: revealed if grade is insufficient (Divine Grade can only be broken by Heavenly Dao)
        if (bHasMirror && Grade < MirrorTier) { return false; }
        // Core check: how many minor stages the observer exceeds the true realm by
        const int32 Gap = ObserverIndex - RealIndex;
        return Gap <= DeceptionLimit;   // Fooled within the deception limit
    }
};
