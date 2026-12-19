#pragma once
#include "CoreMinimal.h"
#include "XiuXianCharacterBackground.generated.h"

// Source/XiuXian/Data/XiuXianCharacterBackground.h
USTRUCT(BlueprintType)
struct XIUXIAN_API FCharacterBackground
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Seed = 0;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Race;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Origin;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FSpiritRootData Root;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Personality;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Goal;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Secret;   // Hidden secret, revealed in the mid-game

    static FCharacterBackground Generate(int32 Seed)
    {
        FRandomStream Rng(Seed);
        // Combine 5 dimensions, deterministic generation
        return FCharacterBackground{ /* ... */ };
    }
};
