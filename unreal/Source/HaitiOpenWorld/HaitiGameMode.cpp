#include "HaitiGameMode.h"

#include "HaitiCharacter.h"
#include "HaitiNeighborhood.h"
#include "Engine/World.h"
#include "GameFramework/Controller.h"
#include "GameFramework/Pawn.h"

AHaitiGameMode::AHaitiGameMode()
{
	DefaultPawnClass = AHaitiCharacter::StaticClass();
}

void AHaitiGameMode::StartPlay()
{
	Super::StartPlay();
	GetWorld()->SpawnActor<AHaitiNeighborhood>(FVector::ZeroVector, FRotator::ZeroRotator);
}

void AHaitiGameMode::RestartPlayer(AController* NewPlayer)
{
	Super::RestartPlayer(NewPlayer);
	if (NewPlayer && NewPlayer->GetPawn())
	{
		NewPlayer->GetPawn()->SetActorLocation(FVector(-220.f, 40.f, 160.f));
	}
}
